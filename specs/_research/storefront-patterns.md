# Storefront patterns research (2026-12-03)

These are notes from a research agent. Most of it comes from established knowledge; only the Shopify OS 2.0 docs were confirmed live. Check the live competitor sites before copying any detail from them.

## Ranked recommendations by MVP value
1. The editor treats a page as an ordered list of sections with settings, stored as JSON, with a draft copy and a published copy.
2. Admins manage a menu tree and collections. Collections are manual or rule-based, with an optional start and end date.
3. Mobile layout: a sticky header with search, a bottom nav, and drill-down through categories.
4. Rendered pages are cached at the edge and purged when the admin publishes.
5. Later: mega menu, faceted filters, per-section scheduling, shuffle sort.

## Header and nav
- Mobile:
  - Sticky top bar with the logo, a full-width search field that is always visible, and the cart with a count badge.
  - A bottom nav with Home, Categories, Cart and Account (optionally Search).
  - The hamburger menu holds only secondary items: pages, policies, the language switch and contact.
  - Once the cart has items, a floating cart bar appears.
- Desktop:
  - Search in the centre, cart and account on the right.
  - Below that, a category strip or an "All categories" mega menu.
- Admin menus, following the Shopify model:
  - A menu has a handle (`main`, `footer`) and nested items, at most 3 levels deep.
  - Each item has a `{bn,en}` label, a link type (collection, category, page, product or URL) and a target that is resolved at render time.
- The BN/EN toggle sits in the header or the drawer.
- No location or area picker.

## Collections
- Manual collections are an ordered list of products: featured, seasonal, hand-picked.
- Automated collections use rules over tag, category, price, stock, created date and discount (`compare_at > price`), matching all or any.
- Sort options: manual, best selling (orders in the last 30 days, recomputed nightly), price, newest, title, and shuffle.
- Shuffle uses a stable daily seed, `hash(collectionId + yyyy-mm-dd)`, so the order stays the same within a day.
- `startsAt` and `endsAt` control visibility. The cache expires at the next boundary.
- Homepage carousel:
  - Shows 8 to 12 products and a "See all" link.
  - The section hides itself when the collection has fewer than N products.
  - Out-of-stock products are hidden from carousels.

## Large category tree
- At most 3 levels: department, category, subcategory.
- Mobile: a two-pane browser, with departments in a left rail and a grid of subcategories on the right (the Blinkit and Instamart pattern).
- Desktop: a mega menu with only the top 8 to 12 departments, plus a full "All categories" page.
- Category landing page:
  - Subcategory chips that scroll horizontally.
  - Breadcrumbs with BreadcrumbList JSON-LD.
  - A sort control.
  - A product grid.
- Product counts include descendants. Nodes with no visible products are hidden from menus and the sitemap. Admins see a warning for empty nodes.
- Filters:
  - MVP: sort, price range, in stock, brand.
  - Later: facets with counts.
  - On mobile, filters open in a bottom sheet.
- URLs:
  - A flat unique slug: `/c/<slug>`.
  - A slug-history table that serves 301 redirects.
  - `?page=` with a canonical URL.
  - hreflang for bn and en.

## Storefront editor (Shopify OS 2.0 concepts)
- Shopify's limits are 25 sections per template and 50 blocks per section. Only sections with presets can be added.
- Minimal version:
  - A `pages` row with draft and published JSON.
  - Section shape: `{id,type,enabled,startsAt?,endsAt?,settings,blocks:[{id,type,settings}]}`.
  - Admin UI:
    - A section list with drag to reorder.
    - A hide/show toggle per section.
    - A settings panel generated from a schema.
    - An "Add section" picker.
    - Save draft, Preview (a signed token in the URL) and Publish.
    - The last 10 published versions are kept for rollback.
  - Each section type has a Zod schema. The storefront ignores unknown section types.
- Section types, in priority order:
  1. Hero slider (separate mobile and desktop images)
  2. Announcement bar
  3. Collection carousel
  4. Category grid
  5. Promo banners (1 to 3 columns)
  6. USP strip
  7. Brand strip
  8. Testimonials

## Performance
- SSR with an edge cache: `s-maxage` of 60 to 300 seconds plus stale-while-revalidate.
- Publishing purges by tag (`home`, `collection:<id>`, `menu:<handle>`).
- Stock and cart are fetched on the client.
- Images:
  - Served from R2 through resizing, at widths 160, 320, 640 and 960, in WebP or AVIF.
  - Every image has a width and a height.
  - Lazy loading, except the hero, which gets `fetchpriority="high"`.
- Bangla fonts are subsetted and use `font-display: swap`.
- Carousels hold at most 8 to 12 items.
- "Load more" instead of infinite scroll.

## Sources
- https://shopify.dev/docs/storefronts/themes/os20
- https://shopify.dev/docs/themes/architecture/templates/json-templates
- https://shopify.dev/docs/storefronts/themes/best-practices/templates-sections-blocks
- https://help.shopify.com/en/manual/products/collections
- https://help.shopify.com/en/manual/online-store/menus-and-links
