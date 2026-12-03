# MVP product decisions (2026-12-03)

Answers from the store owner. Every spec must follow these.

## Catalog
- Up to 3 options per product (Shopify style), at most 100 variants per product.
- Every variant has its own stock, SKU (unique), barcode (searchable, scanner input on the inventory page), price, compare-at price and cost per item.
- Variable weight (fish, meat): fixed packs with an "approximate weight" flag on the variant, at a fixed price. Catch weight is out of scope for the MVP.
- Order quantities are whole numbers only.
- Descriptive attributes (brand, origin, organic and so on) are managed in Settings, are separate from variant options, and can be used as storefront filters.
- Units of measure are managed in Settings with conversion factors.

## Inventory
- A single location for the MVP. The schema should leave room for adding locations later.
- Stock is decremented when the order is placed and restored when it is cancelled. Overselling is prevented atomically.
- Per variant "continue selling when out of stock", off by default. When it is off, the storefront shows "out of stock".
- Stock is never adjusted from the list's +/- buttons. Adjustments happen on the detail page or a bulk adjust view, and require a reason.

## Payments
- COD, plus manual mobile banking (bKash, Nagad, Rocket; the list is configurable).
- Manual methods require the sender number and TrxID at checkout. Duplicate TrxIDs are rejected.
- An order with an unverified manual payment cannot be confirmed. The admin marks the payment paid or failed. When it fails, the payment can be switched to COD or the order cancelled.
- By default the store absorbs the MFS fee. An optional fee per method (percentage or fixed) is off by default and shows as a separate order line when enabled.
- No real gateway in the MVP.

## Orders
- The admin can edit order lines before confirmation. Stock and totals are recalculated, and the change is recorded in the order events.
- Returns can be partial, per line. For each returned line the admin chooses between restocking it and writing it off as damaged.
- Prices are VAT-inclusive, with no separate tax line.
- Delivery time is the zone ETA. There are no time slots.
- Cost is snapshotted on the order line at sale time, and reports show gross profit.

## Customers
- MVP: guest checkout by phone number. Phase 2: SMS OTP login, which links past guest orders by phone number.
- Notifications: none in the MVP, the order page shows the status. SMS comes in phase 2.

## Roles
- owner and staff only.

## Follow-up decisions
- A variant can point at one of its product's images, and the storefront switches the image when that variant is selected.
- Unverified manual payments never auto-cancel. Only the admin cancels them. The dashboard lists the orders waiting for payment verification.
- If an admin line edit makes the promo invalid, the admin is warned and, on confirmation, the promo is removed. The removal is recorded in the order events.
- Refund amount for returned lines is the line price minus that line's proportional share of the discount. The delivery fee is refunded only when the whole order is returned. The admin can override the refund amount.
- Invoices: an optional BIN/VAT number field in the store profile, printed only when it is set.
- SMS provider: decided in phase 2.

## Storefront redesign (006)
- Full redesign following specs/_research/storefront-ux-audit.md and storefront-patterns.md.
- Header: no location element. Admin-managed menus (main, footer), nested up to 3 levels, with a bn/en label, a link to a collection, category, product, page or URL, and a visibility flag. The mega menu shows 2 levels.
- Mobile: a sticky header with search, a bottom nav (max 5 items), and a drawer with categories.
- Categories: max depth 3, enforced in the DB. Product counts include descendants. Empty nodes are hidden from the storefront and warned about in admin. Flat slug, with a slug history for 301 redirects.
- Collections:
  - Manual (drag order) or automated (rules).
  - Optional start and end dates.
  - Sort options: manual, best selling, price, newest, and shuffle with a stable daily seed.
  - Collection pages at /collections/[slug].
- Homepage editor:
  - A section list (drag to reorder, hide/show, per-section schedule).
  - A settings form generated from the schema of each section type.
  - Preview in a separate tab using a signed token.
  - Draft, then publish, keeping the last 10 versions for rollback.
  - Only the homepage is editable for now; the data model allows more pages later.
- Search: a global /search?q= route with server-side queries. The URL is the source of truth for filters, sort and page.

## Stock in (007)
- The store owner decided: Belmonte-style simple stock in; no purchase orders, no suppliers, no receipts. Nothing of that is built or stored.
- Sidebar: Products is a plain leaf link (no children). The Inventory page (/products/inventory) and the Stock in page (/products/stock-in) are reached only from the action buttons in the Products list header: Stock in, Inventory and Adjust stock. The Products item stays active on those sub-pages.
- Stock in page (/products/stock-in): one field to scan a barcode or search by name or SKU; Enter on a typed code adds an exact barcode or SKU match, arrow keys pick from suggestions; scanning the same item again adds 1. Lines with quantity (1 or more) and an optional cost per item; paste lines ("code, quantity"); a note; unknown pasted codes are listed and left out.
- The draft is kept in the browser (localStorage) and offered with Continue or Discard on the next visit. One submit calls POST /admin/inventory/stock-in, which writes one `received` stock_movements row per variant and the new stock in one atomic D1 batch. A result view shows old and new on hand.
- An entered cost per item becomes the variant's `cost_price`; items without a cost keep theirs.
- Adjust stock (damaged, expired, count, correction of one variant) stays as it was. The Inventory page stays as it was in the MVP (per-row quick edit with a reason); the extra columns that showed nothing (Unavailable, Committed, Incoming) are removed.
- Permissions: `product.write` for stock in, as for the other stock changes. No new resources.

## Storefront admin editor (006, redesign of the Online store admin)
- One sidebar item, Online store > Storefront, replaces Homepage and Menus. Both old routes (`/menus`, `/menus/$handle`) redirect to `/online-store`. The sidebar item stays active on both pages below.
- `/online-store` is the overview: header (title, description, "View store" external link, "Store builder" button) and six KPI cards from `GET /admin/storefront/stats` (last 30 Dhaka days, storefront channel, cancelled and refunded left out): online orders, online revenue, average order value (each with a sparkline and change against the 30 days before), published vs hidden products (ratio bar), stock health of published products (in stock, low, out), top 5 products by units sold (bar chart). No conversion KPI: the shop does not record visits.
- `/online-store/builder` is the Store builder (the Home page section), with a back link to Storefront. Five cards, each with an Edit button that opens a dialog: hero and top badge, header navigation, collections, basic store information, store SEO.
- Header navigation: up to 5 categories (table `storefront_nav_categories`, DB trigger plus API `NAV_CATEGORIES_MAX` plus UI limit), reordered with up and down buttons, added from a category tree picker. When the list is empty the header keeps the old layout. The storefront header renders the picked categories (with their subcategories in the mega menu).
- Collections: the 006 `collections` table is reused (kind `manual` from this editor). Added `sort_order` and `show_on_home`. "Shuffle" is `default_sort = 'shuffle'` (daily stable seed). The type shown in the table is derived, never stored: seasonal when it has dates, featured when shown on the home page, otherwise manual. Visible means status active and today (Dhaka) inside the window. Home rows are the visible collections with `show_on_home`, in `sort_order`. Rule-based (automated) collections and a collection page are not part of this editor.
- Hero and top badge reuse `storefront_homepage` (new columns: announcement enabled and link, CTA label and link) plus `storefront_hero_images` (ordered, up to 5, with alt text). Content text is a single language (the shop text), not bn and en pairs.
- Store information: `store_profile` gets `whatsapp`, `about`, `mission`, `vision` (hotline, email, address already there); social links are rows of `store_social_links` (platform, https url). Shown in the footer and the contact page.
- Store SEO: single-row `store_seo` (site title, meta description, OG image, keywords) applied in the storefront `generateMetadata`.
- The storefront reads all of this from the uncached `GET /storefront/home-config` (a save shows on the next load). Home collection rows reference products by their `storefront_products` id (the id the catalog uses), published only.
- Header and footer follow the Belmonte webshop reference (`nexus-belmonte-webshop`: announcement strip, sticky brand bar with category navigation, mobile menu; dark footer with brand blurb, social circles, link columns and a bottom bar), in our green theme with our logo and data (top badge, picked nav categories, store information).
- The footer menu has no admin editor any more (API kept, default "Track order" item stays). The Products tab of the old Homepage page is gone; product publishing stays in the product form.
