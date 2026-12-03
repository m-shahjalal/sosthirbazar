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
