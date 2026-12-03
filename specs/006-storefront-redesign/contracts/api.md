# API contract: storefront redesign

Base: the API origin. All bodies JSON. Errors are `{ error, code, requestId? }`. Money is taka on the wire (`fromPaisa`). `Text` is `{ bn: string, en: string | null }` on public reads, where the server fills the effective language only when `?lang=bn|en` is sent (then the fields are plain strings `label`, `title`); the admin always sees both. Public GETs are cacheable; the `Cache-Control` and `Cache-Tag` of each is listed. Admin routes sit behind the `/admin` guard and the permission shown.

## Cache and tags

Cacheable responses send `Cache-Control: public, max-age=30, s-maxage=60, stale-while-revalidate=300` (shortened so it never crosses a schedule or shuffle boundary: `s-maxage = min(60, seconds to next Dhaka midnight or next schedule edge)`), `ETag`, and `Cache-Tag` (comma separated). Preview and admin responses send `Cache-Control: private, no-store`.

| Tag | Added to | Purged by |
| --- | --- | --- |
| `home` | `/storefront/home` | publish, rollback, discard (no-op), collection or category edit that the home uses (also purges `home`) |
| `menu:<handle>` | `/storefront/menus/<handle>` | menu save |
| `category-tree` | `/storefront/categories/tree`, category pages | category create, edit, move, reorder, archive, slug change |
| `collection:<id>` | `/storefront/collections/<slug>`, `/storefront/products?collection=` | collection edit, product membership edit |
| `catalog` | every list, rail and search response | product create or edit, price change, product status change, stock transition to or from zero |
| `product:<id>` | `/storefront/products/<slug>` | product edit, any stock change on its variants |

Ordinary stock decrements (an order placed with stock left) purge only `product:<id>`; lists tolerate up to 60 seconds of staleness and the client and checkout validate stock.

Purge is `purgeTags(c, tags)` (`lib/cache-purge.ts`): `waitUntil(POST https://api.cloudflare.com/client/v4/zones/{id}/purge_cache {tags})` for each zone in `CF_ZONE_IDS` using secret `CF_PURGE_TOKEN`; a failure is logged and returned to the admin as `warnings: ["CACHE_PURGE_FAILED"]` on the write response. Without the secrets nothing is purged and the TTL applies.

## Public: checkout placement (US7)

`POST /storefront/orders` keeps its body and `Idempotency-Key` behaviour. Added, optional and backwards compatible:

- Request `expectedLines: [{ variantId, unitPrice, quantity }]` (what the shopper saw, in taka) and `expectedTotal` (taka). When sent, the server compares each line's current price and availability with it before writing anything.
- 409 `CART_CHANGED` `{ changes: [{ variantId, name, kind: "price" | "stock" | "unavailable", oldPrice?, newPrice?, requestedQuantity, availableQuantity }], cart: [{ variantId, unitPrice, quantity }], total }` and nothing is created. The client shows the changes, replaces the cart with `cart`, and the shopper confirms; the confirmed request sends the new `expectedLines`. A request without `expectedLines` behaves as today (current prices apply), so older clients keep working.
- Existing codes are unchanged (`OUT_OF_STOCK`, promo and TrxID errors, 429, idempotent replay returns the first order). Network retry with the same key returns the same order.
- `GET /storefront/settings` `paymentMethods[]` already carries instructions and the merchant number; no new field is needed. The exact amount to send is the order payable total computed by the client from the same quote and confirmed by the server response (`payable` on 201).

## Public: guest order tracking

No new endpoint: `/track` calls the existing `GET /storefront/orders/{orderNumber}?phone=` lookup (see `modules/storefront/index.ts`), which already answers 404 `NOT_FOUND` for an unknown order or a phone mismatch, with the same body. Requirements added by this feature: the order number is trimmed, uppercased and Bangla digits are normalised before the call; the lookup keeps its existing rate limit (`lib/rate-limit.ts`, 429 `RATE_LIMITED` with `retryAfter`); a malformed phone returns the same 404 (not 400) so format errors do not leak either, while the form itself validates shape before calling. The `/track` server action forwards the visitor's IP for the limit. Responses are `Cache-Control: private, no-store`. `/track` itself is static and cacheable.

## Public: menus and categories

### GET /storefront/menus/{handle}

`handle` is `main` or `footer`. Query `lang?`. Tags `menu:<handle>`, `category-tree`.

- 200 `{ handle, items: MenuItem[] }` where `MenuItem = { id, label: {bn, en}, badge: {bn, en} | null, href, linkType, showInBottomNav, children: MenuItem[] }`. `href` is resolved on the server (`/c/<path>`, `/collections/<slug>`, `/product/<slug>`, `/contact`, `/track`, `/policies/delivery`, or the URL). Items that are hidden, or whose target is missing, archived, empty (category with no visible products), unpublished or outside its schedule, are omitted together with their subtree only when the item itself is unresolvable (a hidden parent hides its children).
- 404 `NOT_FOUND` unknown handle.

### GET /storefront/categories/tree

Query `depth` (1 to 3, default 3), `menuOnly` (`true`: only `showInMenu` L1 nodes). Tag `category-tree`.

- 200 `{ nodes: CategoryNode[] }`, `CategoryNode = { id, slug, path, name: {bn,en}, imageUrl, showInMenu, sortOrder, productCount, children: CategoryNode[] }`. `path` is the canonical `a/b/c`. `productCount` includes descendants. Nodes with `productCount = 0` and archived nodes are omitted.

### GET /storefront/categories/by-slug/{slug}

Tag `category-tree`.

- 200 `{ category: { id, slug, path, name, description, imageUrl, productCount }, breadcrumbs: [{ name, path }], children: CategoryNode[] }`
- 200 with `{ redirect: "/c/<canonical path>" }` and HTTP header `x-redirect-status: 301` when `slug` is in the slug history; the storefront server turns it into a 301.
- 404 `NOT_FOUND`.

The storefront route `/c/[...path]` takes the last segment as `slug`, then compares the requested path with `category.path` and redirects (301) when they differ.

## Public: listing (shared by category, collection, search)

### GET /storefront/products

The list contract with one documented deviation (see plan, Complexity Tracking): `pageSize` is fixed at 24 (default) or 48, no other value.

Query: `page` (default 1, max 200), `pageSize` (24 or 48), `sort`, `q` (max 100), `category` (slug, includes descendants), `collection` (slug), `price_min`, `price_max` (taka, Bangla digits accepted), `in_stock` (`true`), `brand` (attribute value ids, comma separated, max 20), `organic` (`true`), `deals` (`true`), `attr` (existing `attributeId:valueId` pairs), `lang`.

`sort` is one of `relevance` (only with `q`), `manual` (only with a manual `collection`), `best_selling`, `price_asc`, `price_desc`, `newest`, `shuffle`, `discount`. A sort that does not apply answers 400 `BAD_REQUEST`. Default: `relevance` with `q`, the collection's `defaultSort` with `collection`, otherwise `newest`.

- 200 `{ rows: ProductCard[], total, all, facets, page, pageSize, nextPage: number | null, appliedSort }`
  - `ProductCard = { id, slug, name, imageUrl, imageWidth, imageHeight, imageAlt, unitLabel, price, compareAtPrice | null, discountPercent | null, inStock, isOrganic, variantCount, defaultVariantId, hasOptions }` (price is the cheapest in-stock variant, or cheapest when none).
  - `facets = { brand: [{ id, label, count }], price: { min, max }, inStock: { count }, organic: { count }, deals: { count } }`. Counts are computed with the other filters applied (brand counts ignore the brand filter itself). `all` is the count before filters.
- 400 `BAD_REQUEST` invalid parameters; 404 `NOT_FOUND` unknown or not visible `category` or `collection`.
- Tags `catalog` plus `collection:<id>` or `category-tree`. Queries with `q` are cached for 60 seconds only when `q` is empty after trim is false and length at most 40; others are not edge cached.
- Shuffle: order by `fnv1a32(collectionId + dhakaDate + productId)`. D1 has no such SQL function, so the server loads the filtered, ordered-by-id product ids (capped at 2000), sorts them in code, then slices the page and loads the rows. The response includes `seedDate`.
- Best selling: units from `order_items` joined to `orders` where the order is not cancelled and was placed in the last 30 Dhaka days, grouped by product; ties by `newest`.
- Out-of-stock products come last on collection pages and are excluded when `railMode=true` (rails and carousels).

Search matching (`q`): normalised (trim, lowercase, Bangla digits to ASCII) `LIKE` over product name, display title, category names (bn and en) and brand value, ranked name-prefix first. A SQLite FTS table is a follow-up if the catalog outgrows `LIKE`.

### GET /storefront/search/suggest

Query `q` (2 to 40), `lang?`. Not edge cached beyond 30 seconds.
- 200 `{ products: [{ slug, name, imageUrl, price }] (max 5), categories: [{ path, name }] (max 3) }`

## Public: collections

### GET /storefront/collections/{slug}

Tags `collection:<id>`.
- 200 `{ collection: { id, slug, title, description, imageUrl, imageAlt, kind, defaultSort, startsOn, endsOn, isSeasonal }, related: [{ slug, title }] (max 6), availableSorts: string[] }`
- 404 `NOT_FOUND` when unknown, draft, or outside its window (never 410, so schedules do not leak).

Products come from `GET /storefront/products?collection=<slug>`.

## Public: homepage

### GET /storefront/home

Query `lang?`. Tags `home`, `catalog`.
- 200 `{ version: number, sections: ResolvedSection[], generatedAt }`.
  - The server drops disabled sections, sections outside their window, sections that fail Zod validation (logged, never thrown), unknown types, and sections whose data does not resolve (a `product_rail` with fewer than `minProducts`, a missing collection or category).
  - `ResolvedSection = { id, type, settings, blocks, data }` where `data` is resolved server side: `product_rail.data = { collection: {slug, title}, products: ProductCard[] }`, `product_grid.data = { collection, products (first page), total, nextPage }`, `category_strip.data` and `category_grid.data = { nodes }`.
  - When no section survives, `sections` contains the fallback list `[category_grid auto, product_grid of all-products]`.
- `s-maxage` ends at the earliest upcoming section boundary (`startsOn` or `endsOn` at Dhaka midnight).

### GET /storefront/home?preview={token}

Draft rendering. `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`, `Vary: *`.
- 200 same shape with `{ preview: true, draftOf: <baseVersion> }`.
- 401 `PREVIEW_INVALID` for a bad signature, wrong page, or expired token.

Token: `base64url(JSON{page:"home",exp,nonce}).base64url(HMAC-SHA256(secret, payload))`, `secret = PREVIEW_SECRET` (falls back to `BETTER_AUTH_SECRET` via HKDF label `preview`), 30 minute lifetime.

### GET /storefront/settings (changed)

The `homepage` object is removed. `store`, `paymentMethods`, `customerLogin` and `tracking` are unchanged. `deliveryZones` remains on `/storefront/catalog` until that endpoint is retired (task T069); then it moves to `GET /storefront/delivery-zones`.

## Admin: categories (`category.read`, `category.write`)

- `GET /admin/categories/tree` - `{ nodes: [{ id, parentId, name, nameEn, slug, status, showInMenu, sortOrder, imageUrl, ownProductCount, productCount, childCount, warnings: ["EMPTY"] }] }` flat list ordered for the tree plus counts. Counts include archived and draft products in `ownProductCount` only for the admin view and active, published ones in `productCount` (the storefront number).
- `POST /admin/categories` body `{ parentId?, name, nameEn?, slug?, description?, descriptionEn?, coverImage?, showInMenu?, status? }` - 201. 400 `CATEGORY_TOO_DEEP`, `CATEGORY_CYCLE`, 409 `SLUG_TAKEN` (live slug or history of another category).
- `PATCH /admin/categories/{id}` same fields; a slug change records the old slug in `category_slug_history`. Purges `category-tree`, `catalog`, `home`, `menu:main`, `menu:footer`.
- `POST /admin/categories/{id}/move` body `{ parentId: string | null, beforeId?: string | null, afterId?: string | null }` - moves a subtree and renumbers siblings in one batch. 400 `CATEGORY_TOO_DEEP` or `CATEGORY_CYCLE`.
- `PUT /admin/categories/reorder` body `{ parentId: string | null, orderedIds: string[] }` - must list exactly the current children (409 `STALE_TREE` otherwise).
- `DELETE /admin/categories/{id}` - 409 `CATEGORY_IN_USE` with `{ products, children, menus: [{handle,label}], collections, sections }`.
- `GET /admin/categories/{id}/slug-history` - `{ rows: [{ slug, createdAt }] }`.

The existing flat `GET /admin/categories` list keeps working for pickers.

## Admin: menus (`storefront.read`, `storefront.write`)

- `GET /admin/menus` - `{ rows: [{ id, handle, title, itemCount, updatedAt }] }`
- `GET /admin/menus/{handle}` - `{ id, handle, title, updatedAt, items: AdminMenuItem[] }` nested; `AdminMenuItem = { id, labelBn, labelEn, badgeBn, badgeEn, linkType, target: { id, label } | { pageKey } | { url }, isVisible, showInBottomNav, warnings: ["TARGET_MISSING" | "TARGET_HIDDEN" | "TARGET_EMPTY" | "TARGET_SCHEDULED_OUT"], children }`
- `PUT /admin/menus/{handle}` body `{ baseUpdatedAt, title?, items: NestedItem[] }` - replaces the whole tree in one batch (ids kept when sent, new items get ids). Validation: depth at most 3, at most 60 items per menu, labels 1 to 40, link shape per type, at most one `showInBottomNav` item, `main` has at most 8 top-level items. 409 `STALE_MENU` when `baseUpdatedAt` differs; 400 `MENU_TOO_DEEP`, `BAD_REQUEST`. Purges `menu:<handle>`.
- `GET /admin/menus/link-targets?type=&q=` - picker search `{ rows: [{ id, label }] }` for collection, category and product.

## Admin: collections (`storefront.read`, `storefront.write`)

- `GET /admin/collections` - list contract (`page, pageSize, sort, q, kind, status, visibility`), rows `{ id, slug, titleBn, kind, status, startsOn, endsOn, visibleNow, productCount, updatedAt }`.
- `POST /admin/collections` body `{ slug?, titleBn, titleEn?, descriptionBn?, descriptionEn?, imageUrl?, imageAltBn?, imageAltEn?, kind, matchMode?, defaultSort, startsOn?, endsOn?, status?, rules?: Rule[] }` - 201.
- `GET /admin/collections/{id}` - includes `rules`, and for manual `products: [{ productId, name, imageUrl, position, publishState }]`.
- `PATCH /admin/collections/{id}` - `kind` cannot change (400). Purges `collection:<id>`, `home`.
- `PUT /admin/collections/{id}/products` body `{ orderedProductIds: string[] }` (max 500) - replaces the list and positions in one batch. 400 for an automated collection.
- `PUT /admin/collections/{id}/rules` body `{ matchMode, rules: Rule[] }` (max 12); `Rule = { field, categoryId? | attributeValueId? | intValue? }` shaped per field. Returns `{ matchedCount }`.
- `POST /admin/collections/preview` body `{ kind, matchMode, rules, sort, limit? }` - `{ total, products: ProductCard[] (first 24) }` for the rule builder, without saving.
- `DELETE /admin/collections/{id}` - 409 `COLLECTION_IN_USE` with `{ menus, sections }` (sections looked up in the draft and latest version of each page).

## Admin: pages and homepage editor (`storefront.read`, `storefront.write`)

- `GET /admin/pages/home` - `{ key, hasDraft, draftBaseVersion, latestVersion, draft: Document | null, published: Document, sectionTypes: [{ type, label, schema (JSON Schema from Zod), defaults }] }`. `schema` drives the generated settings form.
- `PUT /admin/pages/home/draft` body `{ baseVersion, document }` - validates every section against its schema (400 `SECTION_INVALID` with `{ errors: [{ sectionId, path, message }] }`), 25 section and 50 block caps, and size; 409 `STALE_DRAFT` when `baseVersion` is not the latest version. Does not purge.
- `DELETE /admin/pages/home/draft` - discards the draft.
- `POST /admin/pages/home/publish` body `{ baseVersion, note? }` - requires a valid draft (or republishes nothing: 400 `NOTHING_TO_PUBLISH`). Inserts the version, prunes to 10, clears the draft, purges `home`. 200 `{ version, warnings? }`. Permission `storefront.write`.
- `GET /admin/pages/home/versions` - `{ rows: [{ versionNo, publishedAt, publishedBy: {id,name}|null, note, sectionCount, isCurrent }] }` (max 10).
- `GET /admin/pages/home/versions/{versionNo}` - the document (for diff and preview).
- `POST /admin/pages/home/rollback` body `{ versionNo }` - inserts a new version copied from that one, clears the draft, purges `home`. 404 when pruned.
- `POST /admin/pages/home/preview-token` - `{ token, url: "<storefront>/?preview=<token>", expiresAt }`.

## Permissions

Add resource `storefront: ["read", "write"]` in `apps/api/src/auth/permissions.ts`: owner read and write, staff read. `requiredFor` maps `/admin/menus`, `/admin/collections`, `/admin/pages` to `storefront`. `/admin/categories` keeps `category`.

## Errors added

`CATEGORY_TOO_DEEP`, `CATEGORY_CYCLE`, `SLUG_TAKEN`, `STALE_TREE`, `CATEGORY_IN_USE`, `MENU_TOO_DEEP`, `STALE_MENU`, `COLLECTION_IN_USE`, `STALE_DRAFT`, `SECTION_INVALID`, `NOTHING_TO_PUBLISH`, `PREVIEW_INVALID`. All are bn and en in the admin through `@sosthirbazar/i18n` keys of the same name.
