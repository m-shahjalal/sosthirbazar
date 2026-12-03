# Implementation Plan: Storefront redesign

**Branch**: `006-storefront-redesign` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)
**Also read**: [data-model.md](data-model.md), [contracts/api.md](contracts/api.md), `specs/decisions.md` (006 section), `specs/_research/storefront-patterns.md`, `specs/_research/storefront-ux-audit.md`

## Summary

The storefront becomes a set of server-rendered, URL-driven pages (`/`, `/c/[...path]`, `/collections/[slug]`, `/search`, `/product/[slug]`) under a new header, mega menu, mobile drawer and bottom nav. The admin gets a menu editor, a category tree editor, a collections manager with a rule builder, and a homepage section editor with draft, preview, publish and rollback. All catalog queries (filters, sort, paging, counts) run on the API; the URL is the state. Public responses are edge cached with tags and purged on publish and on product, category, collection and menu changes. The old `storefront_homepage` settings migrate into the first published homepage version. Work is delivered in the order US1 Header/nav, US2 Category tree, US3 Collections, US4 Editor, US5 Search/filters, US6 Polish, after a small shared foundation.

## Technical Context

Same stack: Hono + Drizzle on D1 (`apps/api`), TanStack Start admin (`apps/web`), vinext (Vite) storefront (`apps/storefront`). Rules for this work: never run `next dev` (use the vinext Vite dev script from `apps/storefront/package.json`), never modify `apps/storefront/tsconfig.json` (use existing path aliases such as `@/lib/...`), no new admin styling library (principle VIII).

Read before implementing (what the plan was built from):

- API: `modules/storefront/index.ts` (762 lines: `/catalog` filters on the client side of the contract, `/products/{slug}`, `/orders`, `/settings` that returns `homepage`), `modules/admin/catalog.ts` (units, categories, attributes under one module), `modules/admin/index.ts` (guard and `requiredFor`), `middleware/cache.ts` (Cache API, `s-maxage=60`, matches only `/storefront/catalog` and `/storefront/products/:slug`, **no purge**), `lib/settings.ts` (`homepageSchema`, `readHomepage`, `saveHomepage`), `lib/list.ts`, `lib/time.ts`, `lib/slug.ts`, `auth/permissions.ts`, `database/schema/*`, `database/README.md`.
- Admin: `routes/online-store.tsx` (435 lines, homepage settings form plus other tabs), `routes/categories.tsx` (flat table with a parent select), `routes/settings.*.tsx`, `components/app-shell.tsx` (navigation), `components/item-picker.tsx` (reuse for products and collections pickers), `@bagdad/ui` (no drag and drop yet).
- Storefront: `components/Header.tsx`, `HeroBanner.tsx`, `StorefrontClient.tsx` (one large client component that filters in memory), `ProductCard.tsx`, `CartDrawer.tsx`, `ProductDetailClient.tsx`, `TopLoader.tsx`, `app/layout.tsx` (Google Fonts link, settings provider), `app/globals.css`, `lib/storefront-api.ts`, `lib/store-settings.tsx`, `lib/server-lang.ts`, `lib/cart-context.tsx`.
- i18n: `packages/i18n/src/messages/{storefront,admin}.ts` and the `bn`/`en` parity test.

### Decisions

**D1 Category depth (database).** Depth is derived through unrolled triggers over at most 3 levels (data-model.md), not a stored `depth` column and not a recursive CTE (SQLite does not allow CTEs inside triggers). A stored depth would be a redundant column needing its own enforcement; the unrolled check is exact because the cap is 3. Rejected: closure table (extra table to keep in sync, needless at this size), materialised path (stored derived value).

**D2 Menus as rows, homepage as a document.** Menu items are relational because they hold foreign keys to collections, categories and products (RESTRICT, so nothing dangles). Homepage sections are a versioned JSON document because their shape differs per type, they are always read and written whole, and versions are snapshots. Rejected: a `sections` table with a `settings` JSON column (still needs JSON validation, and publish and rollback would copy many rows).

**D3 Published pointer.** The published version is the highest `version_no`; no `published_version_id` column to drift. Rollback creates a new version, so history is append-only and version numbers never repeat.

**D4 Edge cache and purge.** The Workers Cache API only deletes by exact URL in the local colo, which cannot serve "purge on publish". Decision: responses carry `Cache-Tag`, are cached by Cloudflare's CDN in front of the Worker (`Cache-Control: public, s-maxage`), and `lib/cache-purge.ts` calls the zone purge-by-tag API for `CF_ZONE_IDS` (API zone and storefront zone) with the Worker secret `CF_PURGE_TOKEN`. `middleware/cache.ts` is rewritten: it keeps the ETag and 304 logic, sets `Cache-Tag` from a `c.set("cacheTags", [...])` the route handlers declare, widens the allow-list to the new public routes, and computes `s-maxage` bounded by the next Dhaka midnight or schedule edge. The Cache API copy is removed (it would not be purged); the CDN is the cache. Local and preview environments without secrets rely on the short TTL, and the e2e script asserts both paths (purge call recorded through a stub zone endpoint set by `CF_API_BASE`). The storefront Worker sets the same headers on its HTML so page caches are purged by the same tags.

**D5 Stock and cache.** Every stock decrement purging `catalog` would defeat the cache, so: a decrement purges `product:<id>`; a transition to or from zero available stock purges `catalog` too (the "in stock" facet and rails depend on it). The decision is made inside the existing `lib/stock.ts` batch helpers, by comparing before and after totals, and the purge runs after the batch with `waitUntil`.

**D6 Shuffle.** `fnv1a32(collectionId + dhakaDate + productId)` computed in code over the filtered id list (capped at 2000 ids), so ordering is deterministic across pages without a D1 function. The date comes from `lib/time.ts` (Dhaka), and the cache TTL stops at Dhaka midnight.

**D7 Best selling.** Computed at query time from `order_items` joined to `orders` (not cancelled, last 30 Dhaka days), grouped by product. No stored counter (principle I). If it measures slow under the real data volume, add a documented derived table with an audit query; not now. Migration adds `idx_order_items_variant` only if the query plan shows a scan.

**D8 Search.** `LIKE` over normalised name, display title, category names and brand value, ranked name-prefix first. Bangla digits normalised. FTS5 is a follow-up (D1 supports it) once the catalog is large.

**D9 Preview.** A stateless HMAC token (no table), 30 minutes, page-bound. The storefront reads `?preview=` on `/` only, fetches the draft with `no-store`, and sends `noindex`. Never cached; tokens in the URL are stripped from analytics.

**D10 Section registry.** One shared package export `@bagdad/contracts/home-sections` holds the Zod schemas and the `sectionTypes` array (used by the API to validate and by the admin to generate forms through `z.toJSONSchema`). The storefront has `components/sections/registry.tsx` mapping type to component. A test asserts that both lists contain the same types. Unknown types are ignored at render.

**D11 Drag and drop.** Add `SortableList` and `SortableTree` to `@bagdad/ui` (`packages/ui/src/elements/sortable*.tsx`), built on `@dnd-kit/core` and `@dnd-kit/sortable` (accessible: keyboard sensor with announcements, pointer and touch sensors), with a test and a `dev.ui` showcase entry, before any route uses them (principle VIII). The tree variant supports indent and outdent by keyboard and a depth limit prop (3).

**D12 Settings form generation.** The section editor renders fields from the JSON Schema (`string`, `Text` bn and en pair, `integer` range, `boolean`, `enum`, `Image` through the existing media uploader, `Link` picker, array of blocks with add, remove and drag), using `useAppForm` field components. Custom field renderers are keyed by schema `x-bagdad-field` metadata (`collection`, `category`, `image`, `link`, `text`).

**D13 Images.** `lib/image.ts` in the storefront builds `srcset` for widths 160, 320, 640, 960 with `/cdn-cgi/image/width=<w>,format=auto,quality=80/<src>` when `IMAGE_RESIZING=on`, else the original URL with the same `sizes`. Every `<img>` gets width, height, alt, `loading="lazy"`, `decoding="async"`; the first hero slide gets `fetchpriority="high"` and is not lazy. Product media dimensions are added to the product image rows in the API response (`imageWidth`, `imageHeight`) from the upload step; legacy images without stored size use a 1:1 box (`aspect-ratio`), so no layout shift.

**D14 Fonts.** Subset Hind Siliguri 400, 500, 600, 700 to the `bengali` and `latin` unicode ranges with `pyftsubset` or `glyphhanger`, convert to `woff2`, place in `apps/storefront/public/fonts/`, declare `@font-face` with `font-display: swap` and `unicode-range`, preload the two weights used above the fold (400, 600 latin plus bengali), keep Noto Sans Bengali as a self-hosted fallback for the rare glyphs missing in Hind Siliguri. Remove the Google Fonts links and `preconnect`. Inter is dropped (latin falls back to Hind Siliguri latin).

**D15 Design tokens.** In `globals.css` as CSS variables mapped into the Tailwind theme: `--brand #228b3e` (fills, icons, logo), `--brand-strong #116a28` (buttons, green text, focus ring), `--brand-stronger #0d5620` (hover, cart badge), `--accent #c2410c` (offer text) and `--accent-fill #d97706` (amber-600 fill), `--surface #f8faf9`, `--card #ffffff`, `--border` slate-200, `--tint` emerald-50, plus a standard emerald ramp (no remapped 600/700). A contrast test (`apps/storefront/scripts/contrast.test.ts`) computes the ratio of every declared foreground and background pair and fails below 4.5 (3 for large text and UI). Sky, rose and lime are removed.

**D16 Focus and motion.** One global `:focus-visible { outline: 2px solid var(--brand-strong); outline-offset: 2px }`, with a lint-style check (a script grepping for `outline-none` or `focus:outline-none` without a `focus-visible:` pair). `@media (prefers-reduced-motion: reduce)` zeroes transitions, animations, smooth scroll and disables carousel autoplay in the component (`matchMedia`) and `TopLoader`.

**D17 Storefront data flow.** Server components fetch from the API (through `lib/storefront-api.ts`) with `next: { revalidate }`-style equivalents available in vinext, otherwise plain `fetch` (the CDN is the cache). Layout fetches `settings` and `menus/main` and `menus/footer` and `categories/tree?menuOnly=true` once per request, and hands them to a `NavProvider`. Page filters are plain `<a>` links and a `<form method="get">` so they work without JavaScript; a small client enhancer (`FilterBar`, `LoadMore`) uses `router.replace` and `fetch` for the in-place experience. `searchParams` are parsed by one `lib/list-params.ts` shared by the three routes and by the API client (validate, normalise Bangla digits, drop defaults so URLs stay canonical).

**D18 i18n.** `packages/i18n/src/messages/storefront.ts` and `admin.ts` get new key groups (`storefront.nav`, `storefront.listing`, `storefront.filters`, `storefront.card`, `storefront.search`, `admin.menus`, `admin.collections`, `admin.homepage`, `admin.categories` additions, error codes). The parity test already requires equal keys in bn and en. Admin-entered content has `*_bn` and `*_en` columns (or `{bn,en}` inside JSON); the API returns the effective string when `?lang=` is given, falling back to bn. Language lives in the existing `server-lang.ts` cookie so server components render the right language and the cache `Vary: Cookie` is avoided by keying the cached public API on `?lang=` (the storefront passes it explicitly).

**D19 Permissions.** New resource `storefront` (owner write, staff read) in `permissions.ts`; `requiredFor` gains `/admin/menus`, `/admin/collections`, `/admin/pages`. The web app uses `usePermission("storefront.write")` to disable edit and publish controls.

**D21 Checkout (US7).** No schema change. The cart-changed check is a read-only comparison at the top of `lib/place-order.ts` that throws `ConflictError("CART_CHANGED", ...)` before the batch, so the batch and idempotency logic are untouched; the final stock and price check inside the batch remains the source of truth against races. State is one reducer; validation rules live in one module shared by blur and submit; the idempotency key is created once per attempt and kept in a ref and in `sessionStorage` so a reload after a network error retries safely, and rotated only after a definitive result or a confirmed cart change. Guest memory stores only name, phone, address and zone (no payment fields). The mobile bottom bar uses `position: sticky` or `fixed` with `env(safe-area-inset-bottom)` and reserves padding so it never covers fields; it replaces the bottom nav and cart bar on this route. Copy buttons use `navigator.clipboard` with a textarea fallback and announce through an `aria-live` region.

**D20 Migrating the homepage settings.** Data-migration inside the schema migration (data-model.md). The `homepage` field leaves `/storefront/settings`; `readHomepage` and `saveHomepage` and the admin form are deleted in the same story (US4). Until US4 ships, the old settings keep working: the redesigned header (US1) reads `store` and `homepage.announcementText` as today; US4's migration is the only step that removes them.

### Files by area

**API (`apps/api/src`)**
- `database/schema/menu.schema.ts`, `collection.schema.ts`, `page.schema.ts` (new); `category.schema.ts`, `settings.schema.ts` (drop `storefrontHomepage`), `index.ts`.
- `migrations/<ts>_storefront_redesign.sql` and its snapshot (generated), with the hand-written triggers and data migration appended after review.
- `lib/categories.ts` (tree, descendants, counts, move and reorder batches, slug history), `lib/menus.ts` (resolve targets, validate, save tree), `lib/collections.ts` (visibility, rule compiler to SQL, shuffle, best selling), `lib/catalog-query.ts` (the shared listing query: filters, facets, sort, paging), `lib/pages.ts` (draft, publish, prune, rollback, resolve sections), `lib/preview-token.ts`, `lib/cache-purge.ts`, `lib/search.ts`.
- `modules/storefront/menus.ts`, `categories.ts`, `products.ts`, `collections.ts`, `home.ts` registered in `modules/storefront/index.ts` (the existing file is already 762 lines; new routes go in sibling files).
- `modules/admin/categories.ts` (moved out of `catalog.ts` and extended), `menus.ts`, `collections.ts`, `pages.ts`; `modules/admin/index.ts` registers them.
- `middleware/cache.ts` rewritten (D4), `lib/stock.ts` and product write paths call `purgeTags`.
- `auth/permissions.ts`, `config/env.ts` (`CF_ZONE_IDS`, `CF_PURGE_TOKEN`, `PREVIEW_SECRET`, `IMAGE_RESIZING`, `STOREFRONT_ORIGIN`), `.dev.vars.example`, `wrangler.jsonc` vars.
- `database/README.md` rows (data-model.md).

**Shared (`packages`)**
- `packages/contracts/src/home-sections.ts` (Zod schemas, types, `sectionTypes`, limits), `list-query` unchanged (storefront list uses a wrapper), `packages/i18n/src/messages/*`.
- `packages/ui/src/elements/sortable-list.tsx`, `sortable-tree.tsx` (+ tests).

**Admin (`apps/web/src`)**
- `routes/categories.tsx` (tree editor with `SortableTree`, counts, warnings, slug history dialog), `routes/menus.tsx` and `routes/menus.$handle.tsx`, `routes/collections.index.tsx`, `routes/collections.$collectionId.tsx` (manual list drag, rule builder, schedule, preview panel), `routes/online-store.tsx` rewritten as the homepage editor (section list, add picker, settings panel, preview, publish, versions dialog), `components/section-form.tsx` (schema-driven), `components/rule-builder.tsx`, `components/menu-item-editor.tsx`, navigation entries in `components/app-shell.tsx`, `routeTree.gen.ts` regenerated by the router plugin (never hand edited).

**Storefront (`apps/storefront`)**
- `app/layout.tsx` (fonts, providers, header, footer, bottom nav), `app/globals.css` (tokens, focus, motion), `public/fonts/*`.
- `app/track/page.tsx` and `components/TrackOrderForm.tsx` (client validation, generic error, redirect signed-in customers through `account-context`), confirmation page (`app/orders/[orderNumber]/page.tsx` and `OrderView.tsx`) gets `CopyOrderNumber` and the tracking note, `lib/storefront-api.ts` `lookupOrder`.
- Checkout (US7): `components/checkout/` split from the 725 line `CheckoutClient.tsx` into `CheckoutForm`, `ContactSection`, `AddressSection`, `ZoneSection` (fee, ETA, `FreeDeliveryProgress`), `PaymentSection` (`ManualPaymentSteps`, `CopyField`), `ReviewSection`, `OrderSummary` (sticky desktop, collapsible mobile), `StickyPlaceBar`, `PromoField`, `ChangedLinesDialog`, `ErrorSummary`; `lib/checkout-state.ts` (reducer, validation, persisted guest fields in `localStorage` with try/catch), `lib/phone.ts` (client port of `normalizePhone` and Bangla digit mapping, tested against the API's cases), `components/OrderView.tsx` and `app/orders/[orderNumber]/page.tsx` confirmation. The existing promo validation, idempotency key ref, TrxID checks and `trackEvent("InitiateCheckout" | "Purchase")` calls are moved, not rewritten.
- `app/page.tsx` (sections or preview), `app/c/[...path]/page.tsx`, `app/collections/[slug]/page.tsx`, `app/search/page.tsx`, `app/sitemap.ts`, `app/robots.ts`.
- `components/header/` (`Header`, `PrimaryNav`, `MegaMenu`, `SearchBox`, `MobileDrawer`, `BottomNav`, `CartBar`, `LanguageSwitch`), `components/listing/` (`ProductGrid`, `FilterBar`, `FilterSheet`, `ActiveChips`, `SortSelect`, `LoadMore`, `Breadcrumbs`, `CategoryChips`), `components/sections/` (registry plus nine components and skeletons), `components/ProductCard.tsx` (rewritten), `Footer.tsx`.
- `lib/storefront-api.ts` (typed clients), `lib/list-params.ts`, `lib/image.ts`, `lib/nav-context.tsx`, `lib/jsonld.ts`. `StorefrontClient.tsx` and `HeroBanner.tsx` are deleted when `app/page.tsx` renders sections.

### Testing plan

- **Unit (vitest)**: category depth and cycle triggers through SQL on an in-memory migrated database; slug history; collection rule compiler for every field and `all` or `any`; shuffle determinism and cross-page stability; best-selling window at Dhaka midnight; visibility window edges; section Zod schemas (valid, invalid, limits) and registry parity; preview token (valid, tampered, expired, wrong page); publish pruning keeps 10; rollback copies; menu validation and resolve; list-params parsing; contrast ratios; `outline-none` guard.
- **Track order** (also in the e2e script): known order and phone opens the order; unknown order, wrong phone and malformed input return the identical body, status and message; a burst beyond the lookup limit returns 429; signed-in customer on `/track` redirects to `/account`; the footer default item and a menu page link resolve to `/track`; confirmation page shows number, copy button and note.
- **Checkout** (also in the e2e script): cash and manual bKash orders as guest and signed in; phone formats and Bangla digits; each validation error; price change and stock change give 409 `CART_CHANGED` with no order, then confirm and place; duplicate and malformed TrxID; promo apply and remove; free delivery progress values; double submit and parallel same key create one order; simulated network failure then retry creates one order; `InitiateCheckout` once and `Purchase` once with unchanged payloads; confirmation content; bn and en at 390px and 1280px.
- **E2E script** `scripts/e2e/e2e_006.py` (same style as the existing `e2e_otp.py`; Python, `requests`, drives a local API and D1, seeds and cleans up to the baseline). It covers: menus CRUD, depth 4 refused, hidden item and missing target; category tree (depth 4 refused through API and raw SQL, cycle, move, counts with descendants, empty hidden, slug redirect 301, delete refused); collections (manual order, every rule field, schedule edges, sorts, shuffle stability across pages and between days using a clock override header allowed only in development, delete refused when used); homepage (migration result, draft invisible, preview token good and bad, publish, 10 version prune, rollback, stale 409, unknown section ignored, invalid section refused); search and filters (term, price, brand, in stock, organic, deals, sort, pagination, URL round trip, Bangla digits); cache (MISS then HIT, ETag 304, purge on publish with the stub zone endpoint, stock transition purge, TTL bound at Dhaka midnight); permissions (staff read only); i18n fallback (en missing returns bn); existing suites (checkout, orders, OTP) still pass.
- **Browser verification** (constitution X), at 1280px and 390px, bn and en, with screenshots read for pixel issues: header and mega menu (hover, click, keyboard, Esc), drawer drill-down, bottom nav and cart bar, home sections, category page with chips and breadcrumbs, collection page (seasonal tag), search and filter sheet, product card states (default, stepper, out of stock, long Bangla names), admin menu, category, collection and homepage editors (drag with mouse and keyboard), preview tab, publish and rollback.
- **Lighthouse mobile** with the Chrome DevTools audit on `/`, `/c/<path>`, `/collections/<slug>`, `/search?q=` and a product page: Performance >= 90, Accessibility >= 95, Best Practices >= 95, SEO >= 95, CLS <= 0.05, LCP <= 2.5s; results recorded in the task notes, regressions fixed.
- Pre-merge gates: `tsc` for api, web and storefront, lint, vitest, `drizzle-kit generate` reports no changes, `drizzle-kit check`, integrity and foreign key checks, clean up to baseline.

## Constitution Check

| Principle | Result | How |
| --- | --- | --- |
| I Normalised data | Pass | Depth derived, published pointer derived, membership and counts derived, no counters. Page document is a snapshot with guarded soft references. README rows planned (data-model.md). |
| II Money paisa | Pass | New `int_value` for price rules is paisa; the API speaks taka at the boundary (`toPaisa`, `fromPaisa`). |
| III Time | Pass | Timestamps ISO UTC; schedules are Dhaka dates; midnight boundaries from `lib/time.ts`. |
| IV Batch and DB invariants | Pass | Triggers and CHECKs for depth, cycles, link shape, kind, slug history; publish, move, reorder and menu save are single batches; failed batches are diagnosed from data. |
| V One list contract | Pass with deviation | Admin lists use `lib/list.ts`. The public listing follows `{ rows, total, all, facets }` and server filter, sort and paging, but `pageSize` is fixed to 24 or 48 (see Complexity Tracking). |
| VI Permissions | Pass | `storefront` resource in `permissions.ts`, `requiredFor`, `usePermission`. |
| VII Bangla first | Pass | bn and en keys for every string; `*_bn`, `*_en` content with bn fallback; the default language is bn. |
| VIII `@bagdad/ui` only | Pass | `SortableList` and `SortableTree` are added to `@bagdad/ui` first, with tests. The storefront is outside the admin rule but reuses tokens defined in one place. |
| IX Shopify-like admin | Pass | Menus and collections follow the established patterns; sticky unsaved bar on editors; behaviour only. |
| X Verified end to end | Pass | Tasks include the e2e script, bn and en at two widths, Lighthouse. |
| XI Migrations | Pass | One generated migration on top of the baseline and 005, hand reviewed, data guard inserts, rehearsed on a copy, `drizzle-kit generate` clean, `check`. No snapshot edited. |
| XII Secrets and public endpoints | Pass | `CF_PURGE_TOKEN` and `PREVIEW_SECRET` are Worker secrets. Public routes validate with Zod and cap `q`, `page`, ids and sizes. Preview tokens are signed and short lived. |
| XIII Plain text | Pass | No em dashes; no generated files edited by hand. |

Re-check after design: unchanged. The one conscious deviation is recorded below.

## Complexity Tracking

| Deviation | Why needed | Simpler alternative rejected |
| --- | --- | --- |
| Public product listing has `pageSize` 24 or 48, not 10, 20, 50, 100 (principle V). Accepted by the owner. | The grid has 2, 3, 5 and 6 columns across breakpoints; 24 fills 2, 3 and 6 columns evenly and 48 is the "more" size. The audit specifies 24. | Using 20 or 50 leaves ragged last rows at 3 and 6 columns. Amending the constitution for all lists was rejected: it is a public-grid concern only. If preferred, amend principle V to say "admin lists" in a separate change. |
| Soft references (`collectionId`, `categoryId`) inside the homepage JSON | Section shape varies by type and is versioned as a whole | A relational `section_refs` table would duplicate the JSON and need syncing on every save; guarded by delete checks and render-time skip instead |
| Hand-written triggers appended to the generated migration | Drizzle cannot express triggers | None; same approach as existing integrity triggers, listed in the README |
| CDN tag purge needs Cloudflare secrets and a zone | Cache API cannot purge across colos | URL-only purge would leave stale pages for minutes in other regions |

## Phases and order

0. **Foundation** (needed by every story): tokens, fonts, focus and motion, `lib/image.ts`, i18n key scaffolding, `cache-purge.ts` and cache middleware rewrite, `storefront` permission, `SortableList` and `SortableTree`, migration skeleton (all tables in one generated migration so later stories only add code).
1. **US1 Header and nav**: menus API and admin editor, header, mega menu, drawer, bottom nav, cart bar, footer, announcement stays on the old `homepage.announcementText` until US4.
2. **US2 Category tree**: triggers, tree API, admin tree editor, slug history, `/c/[...path]`, breadcrumbs, counts, hidden empties. Uses the basic listing from `GET /storefront/products` (filters arrive in US5, sort and paging here).
3. **US3 Collections**: tables, rule compiler, admin UI, public route, sorts, schedule.
4. **US4 Editor**: registry, schemas, API, admin editor, preview, publish, rollback, migration of homepage settings, sections on `/`, retire `StorefrontClient`.
5. **US5 Search and filters**: facets, `LIKE` search, suggest, filter UI and sheet, URL state, load more.
6. **US6 Polish**: product card, grid, a11y sweep, image pipeline audit, Lighthouse work, cache hit audit, sitemap, JSON-LD, cleanup of removed code.
7. **US7 Checkout redesign**: `CART_CHANGED` check, component split and redesign, guest memory, saved addresses, OTP return with prefill, manual payment steps with copy buttons, confirmation page. Needs Phase 0 and US1 only; can run alongside US5 and US6.

Each phase ends with the e2e additions for that story passing and the browser check for the surfaces it added.


## Addendum: Storefront admin editor

Data: reuse `collections`, `storefront_homepage`, `store_profile`; add `storefront_hero_images`, `storefront_nav_categories`, `store_social_links`, `store_seo` (3NF, no stored counts or types). API: `/admin/storefront/{stats,hero,nav,info,seo}`, `/admin/collections*`, public `/storefront/home-config` (uncached). Admin routes `/online-store` and `/online-store/builder`, components in `apps/web/src/components/storefront/`. Storefront: Belmonte-style header and footer adapted to our theme and data. See `specs/decisions.md`.
