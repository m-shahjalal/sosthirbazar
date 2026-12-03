# Data Model: MVP readiness

## idempotency_keys
| Column | Type | Rules |
| --- | --- | --- |
| key | text PK | client supplied UUID, length 16-64 |
| request_hash | text not null | SHA-256 of the normalised request body |
| order_id | text null FK orders CASCADE | set in the same batch as the order |
| created_at | text | ISO UTC; rows older than 24 h are purged by a scheduled handler and ignored on read |

Flow: insert `(key, hash)` first inside the order batch; a unique violation means a repeat: read the row; same hash and `order_id` set returns that order; different hash is 409; `order_id` null (in progress) is 409 retry-after.

## rate_limit_counters
`bucket text` (for example `order:phone:+8801...`), `window_start text` (ISO UTC floor), `count integer`; PK `(bucket, window_start)`; `CHECK count > 0`. Upsert `count = count + 1`; stale windows purged by the scheduled handler.

## orders
- `channel` CHECK widened to `storefront, pos, phone`; `orderChannels` array updated.
- `delivery_slot` column dropped (no time slots; delivery time is the zone ETA). Both changes in one rebuild of `orders` with copy-to-backup, children first.
- No new stored derived values. Customer order count, spend, last order are SQL aggregates over `orders` and `order_items` (excluding cancelled and refunded for spend), exposed by `lib/customers.ts`.

## Normal form
Both new tables are keyed by their primary key and hold no copies of other tables. The idempotency `order_id` is a foreign key, not a snapshot.

## Audit queries
- idempotency rows with an order that no longer matches the key's request (none expected).
- orders with channel `phone` whose first event has no actor.

## Returns

- **order_returns**: `id`, `refund_override_reason text null` (set when the admin changed the suggested amount), `order_id` FK orders RESTRICT, `actor_user_id` FK user SET NULL, `note`, `created_at`.
- **order_return_items**: `id`, `return_id` FK CASCADE, `order_item_id` FK order_items RESTRICT, `quantity integer CHECK > 0`, `disposition text CHECK in ('restock','damaged')`; unique `(return_id, order_item_id)`.
- Rule (trigger `order_return_items_quantity_check`): sum of returned quantity per order item never exceeds `order_items.quantity`.
- Restock writes `stock_movements` (reason `refund`, positive delta, `order_id`) in the same batch; damaged writes none (the sold unit never returns to stock). Refund amount (a `payments` row, kind refund) = `quantity * unit_price` minus the line's proportional discount share (rounded half up in paisa, last line takes the remainder); the amount is a sale fact on the payment row.
- Derived: returned quantity per line, net quantity sold, net revenue, cost of returned stock.

## Order line edits

No new table. An edit is an `order_events` row with `to_status` equal to the current status and a `note` holding a JSON summary (before and after lines, old and new total). Stock changes write `stock_movements` (reasons `order` for extra units, `cancel` for released units, both with `order_id`). `order_items` unique `(order_id, variant_id)` is kept. The update is guarded on `orders.order_status = 'pending'`.

## Gross profit (derived, nothing stored)

Per Dhaka day of `orders.placed_at` (delivered orders only, excluding cancelled): revenue = `sum(quantity * unit_price) - discount_amount` (delivery fee and payment fee excluded), cost = `sum(quantity * unit_cost)` where `unit_cost` is not null, both net of returns (restocked returns remove cost, damaged returns keep it), profit = revenue - cost. Orders with null `unit_cost` lines are counted as "cost unknown".

## Store profile

`store_profile.bin_number text null` (trimmed, max 40). Printed on invoices when not null.

## Refund amount

The refund is a `payments` row of kind refund; its `amount` is the sale fact (suggested value or admin override). Suggested value: sum over returned lines of `quantity * unit_price` minus proportional discount share (half up, remainder on the last line); plus `delivery_fee` (and `payment_fee`) only when every unit of every line is returned in total. Promo removal in a line edit sets `orders.discount_id = NULL` and `discount_amount = 0` in the same batch and writes the event note.
