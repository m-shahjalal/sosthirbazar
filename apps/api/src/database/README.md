# Database

Cloudflare D1 (SQLite) accessed through Drizzle. The schema lives in `schema/`, one file per table or
domain, and `schema/index.ts` re-exports all of it (`import * as schema from "./schema"` still works).
Wrangler applies the SQL in `../../migrations`; drizzle-kit only writes it.

The whole schema is in third normal form (3NF). The two places where a value is stored although it
could be computed are deliberate, guarded and listed in [Deliberate redundancy](#deliberate-redundancy),
together with an audit query for each. Two further values are kept as free text on purpose and are
named there too.
The order and order-item snapshots are not violations; the argument is in
[Snapshots on orders](#snapshots-on-orders-and-order-items-are-not-3nf-violations).

## Conventions

- Money is `INTEGER` paisa (1 taka = 100 paisa). The HTTP API speaks taka; convert only at the API
  boundary with `lib/money.ts` and do every sum in paisa.
- One currency: BDT. There is no `currency` column anywhere (`CURRENCY` in `lib/money.ts` is what the
  API reports). Adding a second currency means adding the column back with a real domain.
- Timestamps are ISO 8601 UTC with milliseconds and a `Z` (`2026-12-03T10:15:30.123Z`), written by the
  column default `strftime('%Y-%m-%dT%H:%M:%fZ','now')` or `nowIso()`. Discount `starts_at` / `ends_at`
  are Dhaka calendar dates (`YYYY-MM-DD`), not instants. The Better Auth tables use integer
  milliseconds because the library works with JS `Date`.
- Enumerations are `TEXT` with a `CHECK (col IN (...))` built from the same `as const` array the
  TypeScript type uses.
- Single-row tables use `id INTEGER PRIMARY KEY CHECK (id = 1)`.
- Secrets are never stored. The Meta Conversions API token is the Worker secret `META_ACCESS_TOKEN`.

## Schema overview

```
categories ──< products ──< product_images
                  │  └───── storefront_products (1:1)
                  ├──< order_items >── orders ──< order_events >── user
                  └──< stock_movements >─┘   │ ├──< payments
                                             │ ├── customers ──< addresses >── delivery_zones
                                             │ ├── delivery_zones
                                             │ └── discounts (soft delete, RESTRICT)
settings: store_profile, payment_methods, tracking_settings, tracking_events, storefront_homepage
storefront (006): menus ──< menu_items;  collections ──< collection_products, collection_rules;  pages ──< page_versions;  categories ──< category_slug_history
auth:     user ──< session, account;  verification;  rate_limit
customer login: customers ──< customer_sessions;  customer_otp_challenges (by phone)
search:   products_fts (FTS5 index, trigger maintained)
```

| Table | What it holds |
| --- | --- |
| `categories` | Catalog tree (`parent_id`), slug, sort order, status. |
| `products` | A listing: name, description, category, flags, status. SKU, price, cost, unit and stock live on its variants. |
| `units` | Units of measure with a whole-number factor to the base unit of their dimension (weight, volume, count, pack); one base per dimension. |
| `options`, `option_values`, `product_options` | Reusable variant options (Weight, Pack) with ordered values; a product uses 0 to 3 of them (`position` 0-2). |
| `attributes`, `attribute_values`, `product_attribute_values` | Descriptive attributes (origin, brand) and one value per attribute per product; flagged ones are storefront filters. Never create variants. |
| `variants`, `variant_option_values` | Sellable variants (1 to 100 per product): SKU, barcode, price, compare-at, cost, unit and pack size, stock, low stock threshold, approximate-weight and continue-selling flags, optional own image. |
| `product_images` | Images of a product; at most one primary (partial unique index). |
| `storefront_products` | Online-store listing of a product: slug, publication state, SEO. 0 or 1 per product. |
| `customers` | Person identified by normalised phone (`+8801XXXXXXXXX`); email optional and unique case-insensitively. |
| `addresses` | A customer's delivery address; area and city come from `delivery_zone_id`. |
| `delivery_zones` | Area, city, fee, free-delivery threshold, ETA, status. |
| `discounts` | Promo codes and rules. Soft deleted (`deleted_at`). |
| `orders` | One sale. Money facts of the sale (`delivery_fee`, `discount_amount`, `payment_fee`) and the status. |
| `order_items` | Lines of an order, pointing at a variant, with snapshots of product name, variant title, unit label, price and cost. |
| `order_events` | One row per status transition (history, actor, note). |
| `payments` | Charges and refunds against an order. The single source of truth for payment status and method. |
| `stock_movements` | Signed stock ledger: reason, optional note, order link, and the user who made a manual adjustment (`actor_user_id`: the admin who adjusted, cancelled or refunded; null for storefront orders, opening balances and older rows). |
| `store_profile`, `payment_methods`, `tracking_settings`, `tracking_events`, `storefront_homepage` | Typed settings (single-row tables plus two code-keyed lists). |
| `user`, `session`, `account`, `verification`, `rate_limit` | Better Auth (admin sign-in only; customers are never in these tables). |
| `customer_otp_challenges`, `customer_sessions` | Storefront customer login by SMS code (spec 005): the one live hashed code per phone, and customer sessions (hashed token). Separate from the Better Auth tables so a customer session can never be an admin session. |
| `products_fts` | FTS5 search index over product name, all variant SKUs and barcodes (`codes`) and category name. |

## Derived values (not stored)

All of these are computed in `lib/payments.ts` as SQL fragments that work as correlated subqueries, so
lists, facets, sorting, analytics, order detail and the storefront order lookup share one definition.

| Value | Definition |
| --- | --- |
| Order subtotal | `sum(order_items.quantity * order_items.unit_price)` |
| Order total | `subtotal - orders.discount_amount + orders.delivery_fee + orders.payment_fee` |
| Line total | `quantity * unit_price` |
| Promo code of an order | `discounts.code` through `orders.discount_id` (the row is never deleted, only `deleted_at` is set; the FK is `RESTRICT`) |
| Payment status of an order | `refunded` when refund rows (status `refunded`) exist and cover everything paid; `paid` when paid charges minus refunds reach the total; `failed` when a charge failed and none is pending or paid; `pending` otherwise (including partly paid or partly refunded) |
| Payment method of an order | `provider` of its first paid charge, else its first pending charge, else its first charge of any status (`cod` when it has none) |
| Payment status of a zero-total order | `paid` once the order is `delivered` (nothing was owed); otherwise `pending` |
| Discount usage (uses of a code) | `count(orders.discount_id = discounts.id)` (`discountUsageSql` in `lib/discounts.ts`) |
| Discount status shown | `disabled` when the stored switch is `disabled`; else `expired` when `ends_at` is before today (Dhaka), `scheduled` when `starts_at` is after today, `expired` when usage reached `usage_limit`, otherwise `active` (`effectiveDiscountStatus`) |
| Status an order event moved from | `lag(to_status)` over the order's events ordered by `(created_at, rowid)`; the first event has no previous status |
| Area and city of an address | `delivery_zones.name` and `.city` through `addresses.delivery_zone_id` |

HTTP responses keep `paymentStatus`, `paymentMethod`, `subtotalAmount`, `totalAmount`; they are derived.
`paymentFee` is stored (`orders.payment_fee`) and included in the total.
The admin order detail also returns `payments: [...]`.

Payment options (feature 003): the confirm gate is the trigger `order_events_confirm_requires_payment` (an
event with `to_status = 'confirmed'` aborts while the order has a pending charge of a manual method) plus the
API check (`PAYMENT_UNVERIFIED`; a failed payment gives `PAYMENT_FAILED`: switch to cash on delivery or
cancel). Cancelling an order cancels its pending manual charge. Payment actions write `order_events` rows
whose `note` is a key the admin UI translates (`payment.verified`, `payment.failed`, `payment.retry`,
`payment.switched_to_cod`, optionally followed by ` | ` and the admin's own text) with `to_status` equal to the
order's current status.

Payment rows: `kind` is `charge` or `refund`; a charge is `pending | paid | failed | cancelled`, a
refund is `pending | refunded | failed | cancelled` (a `CHECK` forbids a refunded charge and a paid
refund). Delivering an order collects the cash on delivery (pending charges become paid, a charge is
created if none exists); refunding an order inserts one refund row for whatever is still paid.

## Deliberate redundancy

Every stored value that could be computed, with how it is kept honest. Anything not in this list is not
stored twice.

| Stored | Equals | Why it is stored | Enforcement | Audit query (must return no rows) |
| --- | --- | --- | --- | --- |
| `variants.stock_quantity` | `sum(stock_movements.delta)` of the variant | `CHECK (stock_quantity >= 0 OR continue_selling = 1)` makes overselling fail atomically (a backorder variant may go below zero); a ledger sum cannot be a CHECK. | Every change writes the ledger row in the same D1 batch (a manual adjustment, single or bulk of up to 200 variants, is one `POST /admin/inventory/adjustments` batch that the CHECK aborts as a whole; a count writes `counted - stock_quantity` and sets the stock to the count); `stock_movements_reason_rules_check` fixes the sign and order link per reason. | `GET /admin/stock/reconciliation`, or `select id from variants p where stock_quantity <> coalesce((select sum(delta) from stock_movements m where m.product_id = p.id), 0)` |
| `orders.order_status` | `to_status` of the latest `order_events` row | The current status is the hottest filter and sort (`idx_orders_status_placed`), and every transition is gated on `order_status = from` so two concurrent transitions cannot both apply. | The event row is written in the same batch as the update. | `select o.id from orders o where o.order_status <> (select to_status from order_events e where e.order_id = o.id order by created_at desc, rowid desc limit 1)` |
| `orders.delivery_zone_id` (with an address) | `addresses.delivery_zone_id` of `shipping_address_id` | The zone the fee was priced for; the order must keep it even if the customer later moves house. | Composite foreign key `(shipping_address_id, delivery_zone_id) -> addresses(id, delivery_zone_id)` (unique index `uq_addresses_id_zone`), all `RESTRICT`: the address cannot be deleted or re-zoned while an order uses it, and `orders_address_zone_check` forbids an address without a zone. The address text is also frozen in `shipping_address_snapshot`. | `select o.id from orders o join addresses a on a.id = o.shipping_address_id where a.delivery_zone_id <> o.delivery_zone_id` |
| `customers.account_created_at` | nothing (when the phone was first proved with an SMS code) | Cannot be derived: sessions expire and are purged. NULL means a guest customer. | Set once with `coalesce` in the batch that creates the first session (`lib/customer-auth.ts`). | `select id from customers where account_created_at is not null and account_created_at < created_at` |
| `orders.delivery_fee`, `discount_amount`, `payment_fee`, `payments.amount` (charge) | `zone fee / discount rule / payment method fee rule / order total` at the time | Facts of the sale: fees and rules change later, history must not. | `CHECK >= 0`; set once at placement. A charge is created for the total in the same batch. The only later writes of `payment_fee`: switching a failed manual payment to cash on delivery sets it to 0 (the fee belonged to that method), and a new manual attempt after a failure sets the new method's fee; both are guarded batches in `modules/admin/payments.ts` that also write the matching charge. | `select p.order_id from payments p join orders o on o.id = p.order_id where p.kind = 'charge' and p.status in ('pending', 'paid') and p.amount <> coalesce((select sum(i.quantity * i.unit_price) from order_items i where i.order_id = o.id), 0) - o.discount_amount + o.delivery_fee + o.payment_fee` (a live charge equals the total; failed and cancelled charges keep the amount they were asked for) |
| `payments.method_name_bn`, `method_name_en`, `merchant_number_snapshot` | `payment_methods.name_bn`, `name_en`, `merchant_number` at placement | Facts of the sale: what the method was called and which number the customer was asked to pay. Methods are renamed and their numbers change. | Written once in the placement (or retry, switch) batch, never updated; null on refunds and on rows from before payment options. | `select id from payments where kind = 'charge' and method_name_en is null and created_at > '2026-12-03T09:14'` (every new charge has its name snapshot) |
| `payments.transaction_id` | the customer's TrxID typed text | Stored in one normal form (upper case, no spaces, 6 to 32 letters or digits; `lib/transaction-id.ts`) so the unique index `(provider, transaction_id)` is the duplicate guard, including under simultaneous orders. | Normalised on write by the API; unique index; `payments_manual_fields_check` requires sender number and TrxID for every manual charge. | `select provider, transaction_id from payments where transaction_id is not null group by 1, 2 having count(*) > 1` and `select id from payments where transaction_id <> upper(replace(transaction_id, ' ', ''))` |
| `products_fts` | name, category name of `products`; SKUs and barcodes of `variants` | Search index; normal forms apply to relations. | Triggers `products_fts_*` and `variants_fts_*`. | `select product_id from products_fts where product_id not in (select id from products)` and the reverse |

Stored on purpose as free text (not derived, not checked): `storefront_homepage.announcement_text` and
`free_delivery_text` repeat, in marketing words, the delivery zones' free-delivery threshold and ETA
("free delivery over 1,000 taka"). They are copy written by a person, not data; if a zone's threshold
changes the text must be edited by hand. The store hotline is no longer duplicated: it lives only in
`store_profile.hotline`.

Removed because they drifted or were derivable: `discounts.usage_count` (the uses are the orders; a
trigger refuses the order that would exceed `usage_limit`, and a limit below the uses so far),
`order_events.from_status` (`lag(to_status)`), the stored `scheduled` / `expired` discount statuses
(derived), `storefront_homepage.hotline`.

Usage limit enforcement: `orders_discount_limit_insert` (and `_update`) count the orders that already
use the code and abort the insert when `usage_limit` is reached. Inside one D1 batch the count and the
insert are one transaction, so two concurrent orders cannot both take the last use. Cancelled and
refunded orders still count as a use. `discounts_limit_not_below_uses` stops lowering the limit below the
uses so far. The API maps the failure to a 409.

## Snapshots on orders and order items are not 3NF violations

`orders.customer_name`, `orders.customer_phone`, `orders.shipping_address_snapshot`,
`order_items.product_name`, `order_items.unit_label` and `order_items.unit_price` are facts of the sale:
what the customer typed, what the label said and what the price was at that moment. 3NF forbids a
non-key attribute that depends on another non-key attribute. These do not:

- `customer_id -> customer_name` does **not** hold inside `orders`. The same `customer_id` appears on
  orders with different `customer_name` and `customer_phone` values (the customer retyped them, or the
  `customers` row was renamed later). Without that dependency there is no transitive path
  `order -> customer_id -> customer_name`; the name depends on the order key alone.
- `product_id -> product_name`, `unit_label`, `unit_price` does **not** hold inside `order_items`: the
  product is renamed, repriced and re-sized after the sale and old lines must not change. The values
  depend on the line key (`id`) alone.
- `shipping_address_id -> shipping_address_snapshot` does not hold either: the address row can be edited,
  the text printed on the parcel label cannot (the address row itself is `RESTRICT`ed while an order uses it).
- `orders.payment_fee` is the manual payment method's fee at placement (basis points of the order for a
  percent fee, a fixed paisa amount otherwise, rounded half up). The rule lives only in
  `payment_methods`; the amount depends on the order key alone, like `delivery_fee`.
- `orders.delivery_fee` and `orders.discount_amount` are the amounts charged. They are not functions of
  the zone or discount (fees and rules change), so they depend on the order key alone.
- `orders.delivery_zone_id` is the zone the fee was priced for. An order can exist without an address,
  so it is not derivable from `shipping_address_id` alone; where both exist the composite foreign key
  guarantees they agree (see Deliberate redundancy).

Removing the snapshots would rewrite history whenever a product, customer or address changes, which is
the opposite of what an order record is for.

## Variants: tables, normal forms and audit queries

| Table | Candidate keys | Functional dependencies | 3NF |
| --- | --- | --- | --- |
| `units` | `id`, `code` | `id -> dimension, code, names, symbols, factor, status, sort_order`; `code -> id` | Yes. Partial unique index `uq_units_base` allows one factor-1 unit per dimension. |
| `options`, `attributes` | `id`, `lower(name_en)` | `id -> name_bn, name_en, sort_order (, is_filter)` | Yes. |
| `option_values`, `attribute_values` | `id`, `(owner_id, id)`, `(owner_id, lower(label_en))` | `id -> owner_id, label_bn, label_en, sort_order` | Yes. |
| `product_options` | `(product_id, option_id)`, `(product_id, position)` | `-> position` | Yes. `position BETWEEN 0 AND 2` is the 3 option limit. |
| `product_attribute_values` | `(product_id, attribute_id)` | `-> attribute_value_id` | Yes. Composite FK ties the value to its attribute. |
| `variants` | `id`, `sku`, `barcode` | `id -> product_id, sku, barcode, price, compare_at_price, cost_price, unit_id, unit_quantity, stock_quantity, low_stock_threshold, flags, image_id, status, position, timestamps` | Yes. The title is derived from the option values and the stock level (in, low, out) from `stock_quantity` and `low_stock_threshold`; neither is stored. Composite FK `(image_id, product_id)` keeps the image inside the product (NO ACTION, so deleting a product is not blocked by cascade order). |
| `variant_option_values` | `(variant_id, option_id)` | `-> option_value_id` | Yes. Composite FK to `option_values(option_id, id)`. |

Triggers: `variants_keep_one` (a product keeps one variant), `variant_option_values_product_option_check`, `variants_unique_combination`, `product_options_in_use`, and `variants_fts_*` for search. The remaining rules (one value per product option, 100 variants) are checked in the API and audited:

```sql
-- products without a variant
select id from products p where not exists (select 1 from variants v where v.product_id = p.id);
-- variant values of an option the product does not use
select v.id from variant_option_values x join variants v on v.id = x.variant_id
  where not exists (select 1 from product_options po where po.product_id = v.product_id and po.option_id = x.option_id);
-- a variant that does not have exactly one value per product option
select v.id from variants v where (select count(*) from variant_option_values x where x.variant_id = v.id)
  <> (select count(*) from product_options po where po.product_id = v.product_id);
-- more than 100 variants
select product_id from variants group by product_id having count(*) > 100;
```

Order lines (`order_items`) snapshot `product_name`, `variant_title`, `unit_label`, `unit_price` and `unit_cost` (cost per item at the time of the sale); like the other snapshots they are facts of the sale. Adding locations later: a `locations` table, `inventory_levels(variant_id, location_id, quantity)` replacing `variants.stock_quantity`, and `location_id` on `stock_movements`.

Rolling out migration `20261203081440_units_options_variants.sql`: it rebuilds `products`, `product_images`, `storefront_products`, `stock_movements` and `order_items` (copy-to-backup) and aborts through guard inserts if a unit type is unknown, a SKU is blank, a compare-at price is below the price, the ledger does not match stock, or any count changes. Back up and rehearse on staging first (see the runbook), and deploy the API only after it succeeds: the old API cannot read the new schema.

## Normal-form analysis per table

Notation: the candidate keys are listed first, then the functional dependencies (FDs) that matter. A
table is in 3NF when, for every FD `X -> A`, either `X` is a superkey or `A` is part of a candidate key.
All tables below are in 1NF: every column is atomic, there are no repeating groups and no list columns.

| Table | Candidate keys | Functional dependencies | 3NF |
| --- | --- | --- | --- |
| `categories` | `id`, `slug` | `id -> parent_id, name, slug, description, cover_image, sort_order, status, created_at, updated_at`; `slug -> id` | Yes. `parent_id` is a reference, the tree is not flattened into columns. |
| `products` | `id` | `id -> category_id, name, description, is_perishable, is_organic, status, timestamps` (SKU, price, cost, unit and stock moved to `variants`) | Yes. Nothing about the category is copied (name, slug come from `categories`). `unit_type` and `unit_value` together describe one unit and do not determine each other or anything else. `stock_quantity`: see Deliberate redundancy. |
| `product_images` | `id` | `id -> product_id, url, alt_text, sort_order, is_primary`. The partial unique index enforces "one primary per product" without a derived column. | Yes. |
| `storefront_products` | `id`, `product_id`, `slug` | `id -> product_id, slug, display_title, short_description, status, published_at, is_featured, sort_order, seo_*, canonical_url, og_*, timestamps`; `product_id -> id`; `slug -> id` | Yes. `published_at` records when the listing was published, which `status` cannot tell, so neither determines the other. `display_title` is an optional storefront override of `products.name` (the shop window may word it differently), nullable and read as `coalesce(display_title, products.name)`; it is a separate fact, not a copy. `seo_keywords` is the single string of `<meta name="keywords">`, never queried or split. The unused `social_tags` column was dropped. |
| `customers` | `id`, `phone`, `lower(email)` | `id -> name, email, phone, status, account_created_at, timestamps`; `phone -> id`; `lower(email) -> id` | Yes. The API stores `+8801[3-9]XXXXXXXX` only (`normalizePhone`), but there is no CHECK: the one existing customer has a non-Bangladeshi number that cannot be normalised, and rewriting it would change a real order's customer. |
| `addresses` | `id`, `(id, delivery_zone_id)` (target of the orders foreign key), `(customer_id, address_line1, delivery_zone_id)` | `id -> customer_id, label, address_line1, address_line2, delivery_zone_id, postal_code, is_default, created_at` | Yes. The former `area` and `city` columns depended on the zone (`delivery_zone_id -> area, city`), a transitive dependency, so they were replaced by the foreign key. `label` is a free name of this address ("Home"), not a code with its own attributes. `is_default` is per row; the partial unique index allows one default per customer. |
| `delivery_zones` | `id`, `(city, name)` | `id -> name, city, delivery_fee, free_delivery_threshold, estimated_minutes, status` | Yes. `city` is an attribute of the zone and nothing else depends on it, so there is no transitive dependency. A `cities` table would hold only a name today (one city, Dhaka) and add a join to every zone and storefront read for no integrity gain; if a city ever gains its own attributes (a fee rule, a timezone) it becomes a table at that point. |
| `discounts` | `id`, `upper(code)` among live rows | `id -> code, name, description, type, value, min_order_amount, max_discount_amount, usage_limit, starts_at, ends_at, status, deleted_at, timestamps`; `upper(code) -> id` (live rows) | Yes. `value` is one attribute whose unit is fixed by `type` (paisa for `fixed`, percent for `percentage`, unused for `free_delivery`); `type` is part of the same row key's dependents, so `type -> value` does not hold. A `CHECK` guards each shape. `status` is only the admin's switch (`active | disabled`); the label shown (active, scheduled, expired) is computed from dates and usage (`effectiveDiscountStatus`). Usage is `count(orders)`, not a column. CHECKs: dates are real `YYYY-MM-DD` dates (`date(x) IS x`), `ends_at >= starts_at`, `max_discount_amount` only for `percentage`, `usage_limit > 0`. Soft delete keeps every order's promo reachable. |
| `orders` | `id`, `order_number` | `id -> order_number, channel, customer_id, shipping_address_id, delivery_zone_id, discount_id, customer_name, customer_phone, shipping_address_snapshot, order_status, delivery_fee, discount_amount, payment_fee, delivery_slot, notes, placed_at, updated_at`; `order_number -> id` | Yes. Subtotal, total, payment status, payment method and promo code are not stored (see Derived values). Snapshots: see the section above. `order_status` and `delivery_zone_id`: see Deliberate redundancy. `delivery_slot` is the label the customer chose, not a reference to a slot table (slots are not an entity). |
| `order_items` | `id`, `(order_id, variant_id)` | `id -> order_id, variant_id, product_name, variant_title, unit_label, quantity, unit_price, unit_cost` | Yes. `total_price` was `quantity * unit_price` and is gone. Snapshots: see above. |
| `order_events` | `id` | `id -> order_id, to_status, actor_user_id, note, created_at` | Yes. `from_status` was the previous event's `to_status` (derivable from another row) and is gone; reads use `lag()`. |
| `payments` | `id`, `(provider, transaction_id)` where `transaction_id` is not null | `id -> order_id, kind, provider, transaction_id, method_name_bn, method_name_en, merchant_number_snapshot, sender_number, verified_by_user_id, verified_at, verify_note, amount, status, paid_at, created_at` | Yes. Method, status and currency are no longer on `orders` or repeated per row (`currency` removed). `paid_at` is the time of this payment's settlement. `provider` is a foreign key (`RESTRICT`) to `payment_methods.code` instead of a fixed list. The snapshot columns are facts of the sale (see Deliberate redundancy). `sender_number`, `verified_*` and `verify_note` depend on this payment only; `payments_verified_check` requires `verified_at` once a manual charge is paid or failed. |
| `stock_movements` | `id` | `id -> variant_id, delta, reason, order_id, note, actor_user_id, created_at` | Yes. `reason` classifies the movement; `stock_movements_reason_rules_check` ties it to the sign of `delta` and to `order_id` (order: negative with an order; cancel and refund: positive with an order; received: positive; damaged and expired: negative; count and correction: any sign; the last four without an order). `order_id` is `RESTRICT`; `actor_user_id` is `SET NULL` (a deleted user leaves the row). |
| `store_profile` | `id` (always 1) | `id -> name, hotline, email, address, city, country, updated_at` | Yes. One row, no repeating groups (this replaces a JSON blob). |
| `payment_methods` | `code`, the one `cod` row (partial unique index on `kind`) | `code -> kind, name_bn, name_en, merchant_number, account_type, instructions_bn, instructions_en, fee_type, fee_value, enabled, sort_order, updated_at` | Yes. One row per method (the owner adds more). Cash on delivery is `kind = 'cod'` and has no number or fee (`payment_methods_cod_check`); an enabled manual method needs a number, account type and both instructions (`payment_methods_enabled_manual_check`); `fee_type` is `none | fixed | percent` and `fee_value` is paisa or basis points. A method with payments is turned off, never deleted (`RESTRICT`). |
| `tracking_settings` | `id` (always 1) | `id -> meta_pixel_id, meta_test_event_code, meta_enabled, google_analytics_id, updated_at` | Yes. |
| `tracking_events` | `event` | `event -> enabled` | Yes. One row per event instead of one column per event. |
| `storefront_homepage` | `id` (always 1) | `id -> announcement_text, hero_badge, hero_title, hero_subtitle, free_delivery_text, updated_at` | Yes. The hotline was a copy of `store_profile.hotline` and is gone. `free_delivery_text` is free copy (see Deliberate redundancy). |
| `user` (Better Auth) | `id`, `email` | `id -> name, email, email_verified, image, role, timestamps`; `email -> id` | Yes. |
| `session` (Better Auth) | `id`, `token` | `id -> expires_at, token, user_id, ip_address, user_agent, timestamps`; `token -> id` | Yes. |
| `account` (Better Auth) | `id`, `(provider_id, account_id)` (one external identity belongs to one account row; the library looks accounts up by it) | `id -> account_id, provider_id, user_id, tokens, scope, password, timestamps` | Yes. Credentials belong to the account row, not to the user. |
| `verification` (Better Auth) | `id` | `id -> identifier, value, expires_at, timestamps` | Yes. |
| `rate_limit` (Better Auth) | `id`, `key` | `id -> key, count, last_request`; `key -> id` | Yes. |
| `customer_otp_challenges` | `phone` | `phone -> code_hash, expires_at, attempts, locked_until, sent_at, created_at` | Yes. `phone` is the key, not a copy of `customers.phone` (a challenge exists before the customer does). `expires_at` is `sent_at` plus the lifetime, stored so a policy change does not rewrite live codes. |
| `customer_sessions` | `id`, `token_hash` | `id -> customer_id, token_hash, expires_at, created_at` | Yes. Only a SHA-256 of the cookie token is stored. |
| `products_fts` | (virtual) | Copies of `products.name`, `products.sku` and `categories.name` | Not a relation: a trigger-maintained search index (see Deliberate redundancy). |

### What changed to get here

| Problem | Fix |
| --- | --- |
| `orders.payment_status` and `payment_method` duplicated `payments` | Dropped; derived from `payments` (now with `kind` and `cancelled`) |
| `orders.total_amount` and `subtotal_amount`, `order_items.total_price` derived | Dropped; computed from the items, discount and delivery fee |
| `orders.discount_code` duplicated `discounts.code` | Dropped; `discount_id` is `RESTRICT` and discounts are soft deleted |
| `addresses.area` and `city` duplicated the zone | Replaced by `addresses.delivery_zone_id` (`RESTRICT`) |
| Constant `currency` columns on `products`, `orders`, `payments` | Dropped; single currency, documented |
| `store_settings` JSON blobs | Typed tables (`store_profile`, `payment_methods`, `tracking_settings`, `tracking_events`, `storefront_homepage`) |
| `storefront_products.social_tags` unused free-text list | Dropped |
| `discounts.usage_count` drifted from the orders | Dropped; usage is `count(orders)`, enforced by triggers |
| `orders.delivery_zone_id` could contradict the address zone | Composite foreign key to `addresses(id, delivery_zone_id)`, `RESTRICT` |
| `order_events.from_status` derivable from the previous event | Dropped; `lag()` |
| Stored `scheduled` / `expired` discount status | Only `active \| disabled` stored; rest derived |
| `storefront_homepage.hotline` duplicated `store_profile.hotline` | Dropped |
| Stock ledger sign / order link by convention only | `stock_movements_reason_rules_check` |
| Duplicate lines and zones possible | Unique `(order_id, product_id)` and `(city, name)` |
| Payment method picked the first charge even if failed | Paid, else pending, else first |

## Storefront redesign (006): menus, collections, pages

Added by `20261203144259_storefront_redesign.sql`. Depth is never stored: category and menu depth are derived with fixed
self-joins in triggers (at most 3 levels, so no CTE is needed), and descendant counts, collection membership, best-selling
rank and shuffle order are computed on demand.

| Table | What it holds |
| --- | --- |
| `menus` | One row per navigation menu (`main`, `footer`), seeded. `updated_at` is the concurrency token of a save. |
| `menu_items` | The menu tree (`parent_id`, `sort_order`), bn and en label, badge, one link target column that matches `link_type`, visibility and the one bottom-nav (Offers) item. |
| `collections`, `collection_products`, `collection_rules` | Manual (ordered product list) or automated (rules) product sets with an optional Dhaka-date window. `kind` is immutable. |
| `pages`, `page_versions` | The editable homepage: one draft document and at most 10 immutable published versions; the live one is the largest `version_no`. |
| `category_slug_history` | Former category slugs, for 301 redirects. |
| `categories` (extended) | `name_en`, `description_en`, `show_in_menu`. |

`storefront_homepage` is still present: it is dropped, after its data is copied into `page_versions` version 1, by the
migration that ships with the homepage editor (the old admin form and `/storefront/settings.homepage` depend on it until then).

| Table | Normal form | Why |
| --- | --- | --- |
| `menus` | 3NF | Key `id` (and `handle`); `title` and `updated_at` depend on it only. |
| `menu_items` | 3NF | Every column depends on `id`. The five target columns are mutually exclusive by `menu_items_link_check`, so no value is stored twice. Depth is derived. |
| `collections` | 3NF | Visibility, counts and membership are derived. |
| `collection_products` | 3NF | Key `(collection_id, product_id)`; `position` depends on the whole key. |
| `collection_rules` | 3NF | Shape per `field` enforced by `collection_rules_shape`. |
| `pages`, `page_versions` | 3NF | A version is a snapshot document (like an order snapshot): a fact of publishing, never rewritten. No "current" pointer exists. The draft is one nullable column of its page. Soft references to collections and categories inside the JSON are guarded by the admin delete checks (listed in the plan). |
| `category_slug_history` | 3NF | Key `slug`; `category_id` and `created_at` depend on it. |

Deliberate redundancy added by this feature: none.

Audit queries (each must return no rows):

```sql
-- published page versions per page, at most 10
SELECT page_key, count(*) FROM page_versions GROUP BY page_key HAVING count(*) > 10;
-- menu items whose link column does not match link_type (impossible by CHECK, kept as a query)
SELECT id FROM menu_items WHERE NOT ((link_type = 'collection' AND collection_id IS NOT NULL) OR (link_type = 'category' AND category_id IS NOT NULL)
  OR (link_type = 'product' AND product_id IS NOT NULL) OR (link_type = 'page' AND page_key IS NOT NULL) OR (link_type = 'url' AND url IS NOT NULL));
-- categories deeper than 3 levels
SELECT c.id FROM categories c JOIN categories p ON p.id = c.parent_id JOIN categories g ON g.id = p.parent_id JOIN categories r ON r.id = g.parent_id;
-- menu items deeper than 3 levels, or whose parent is in another menu
SELECT c.id FROM menu_items c JOIN menu_items p ON p.id = c.parent_id JOIN menu_items g ON g.id = p.parent_id JOIN menu_items r ON r.id = g.parent_id;
SELECT c.id FROM menu_items c JOIN menu_items p ON p.id = c.parent_id WHERE p.menu_id <> c.menu_id;
```

The triggers are in the migration, not in the Drizzle schema, and are tested on a real SQLite in `lib/storefront-schema.test.ts`.
The `categories` columns were added with `ALTER TABLE ... ADD` instead of the table rebuild drizzle-kit proposed, because
`DROP TABLE categories` is unsafe on D1 for a table with children.

## Migration workflow

1. Edit the schema files in `schema/`.
2. `pnpm db:generate` (or `npx drizzle-kit generate --name what_changed`). It writes the SQL and a
   snapshot in `migrations/meta`. Never edit an existing migration or snapshot; only add new ones.
   drizzle-kit asks whether a new column is a rename and needs a terminal; pick "create" unless it is.
3. Review the SQL by hand. SQLite cannot alter column types, defaults or `CHECK`s that mention a column,
   so drizzle-kit rebuilds the table with `DROP TABLE`. On D1 that is **not safe for a table with
   children**: foreign keys are enforced and `DROP TABLE` runs an implicit `DELETE` that fires
   `ON DELETE CASCADE` / `SET NULL`, which would wipe order items, payments and the stock ledger.
   Use the copy-to-backup pattern of `migrations/20261202180812_integrity_overhaul.sql` and
   `migrations/20261203031712_third_normal_form.sql`: `PRAGMA defer_foreign_keys = on`, copy every
   affected table to `_b_*`, drop children before parents, recreate parents before children, copy back,
   drop the backups. Triggers on a dropped table go with it; recreate them (`products_fts_*`). Add guard
   inserts into a `CHECK (ok = 0)` table to abort the migration when the data breaks an assumption.
4. `pnpm db:migrate:local` applies the migrations to the local D1. `npx drizzle-kit generate` must then
   report "No schema changes" and `npx drizzle-kit check` must pass.
5. Back up first. `wrangler d1 export` refuses databases with FTS5 virtual tables, so use
   `sqlite3 <file>.sqlite ".backup before.sqlite"` on the file under `.wrangler/state/v3/d1`.
6. Remote: `pnpm db:migrate:remote`. Take a D1 backup (`wrangler d1 time-travel`) before.

## Runbook: remote migration

Run from `apps/api`. Use `--env production` (or `staging`) on every command, and
database name `bagdad-db-production` (or the staging name from `wrangler.jsonc`). Do staging first.
Commands follow `wrangler d1 --help` (export, execute, time-travel, migrations); check
`wrangler d1 <command> --help` after a wrangler upgrade.

### 1. Back up

Time Travel is the primary backup. D1 keeps 30 days of point-in-time history and it is always on.
Record the bookmark before touching anything:

```sh
wrangler d1 time-travel info bagdad-db-production
# note the printed "bookmark" and timestamp, for example 00000085-0000024c-...
```

For a portable SQL copy, note that `wrangler d1 export --remote` fails while the database has the
`products_fts` FTS5 virtual table (virtual tables cannot be exported). Work around it by exporting
every table except `products_fts` and its shadow tables (`products_fts_data`, `_idx`, `_content`,
`_docsize`, `_config`):

```sh
for t in $(wrangler d1 execute bagdad-db-production --remote --json \
  --command "select name from sqlite_master where type='table' and name not like 'products_fts%' and name not like '_cf_%' and name not like 'sqlite_%'" \
  | jq -r '.[0].results[].name'); do
  wrangler d1 export bagdad-db-production --remote --table "$t" --output "backup/$t.sql"
done
```

The FTS index is derived data. It is rebuilt by the statements in
`migrations/*_product_search_fts.sql` (`CREATE VIRTUAL TABLE`, then `INSERT ... SELECT`), so it
does not need to be in the backup. Alternatively, drop the triggers and the virtual table, export,
then re-run that migration's SQL; prefer the per-table loop, which changes nothing.

### 2. Apply

```sh
wrangler d1 migrations list bagdad-db-production --remote      # what is pending
wrangler d1 migrations apply bagdad-db-production --remote     # applies in filename order
```

Migrations apply in ascending filename order (`0001_...` first, then the timestamped ones) and each
runs in a transaction; a failing file stops the run and later files are not applied. Never edit a
migration that has already been applied remotely. Deploy the API (`wrangler deploy --env production`)
only after the migrations succeed, and deploy admin and storefront after the API.

### 3. Verify

```sh
wrangler d1 migrations list bagdad-db-production --remote      # expect: no migrations to apply
wrangler d1 execute bagdad-db-production --remote --command "select count(*) products from products"
wrangler d1 execute bagdad-db-production --remote --command "select count(*) from products_fts"   # equals products
wrangler d1 execute bagdad-db-production --remote --command "pragma foreign_key_check"            # no rows
wrangler d1 execute bagdad-db-production --remote --command "pragma integrity_check"              # ok
# stock ledger matches stock, expect 0 rows
wrangler d1 execute bagdad-db-production --remote --command "select v.id from variants v left join stock_movements m on m.variant_id = v.id group by v.id having v.stock_quantity != coalesce(sum(m.delta), 0)"
```

Then smoke test: sign in as the owner, open an order (Payments card), `GET /storefront/settings`,
and place and cancel a test order.

### 4. Roll back

Restore to the bookmark from step 1 (or a timestamp just before the migration). This rewinds the
whole database, including data written since, so deploy the previous API version first or put the
shop in maintenance:

```sh
wrangler d1 time-travel restore bagdad-db-production --bookmark=<bookmark>
# or: --timestamp=2026-12-03T10:00:00Z
```

`restore` prints the bookmark it replaced, so the restore itself can be undone the same way.
Wrangler has no fork command; `time-travel info --timestamp=<time>` shows the bookmark for a past moment.
