# Data Model: Payment options

## payment_methods (extended; today: code PK, enabled, sort_order, updated_at)
| Column | Type | Rules |
| --- | --- | --- |
| code | text PK | slug, e.g. `bkash`; referenced by payments |
| kind | text | CHECK in (cod, manual); `cod` row is unique (partial unique index where kind = 'cod') |
| name_bn, name_en | text not null | |
| merchant_number | text null | required when kind = manual and enabled = 1 (CHECK) |
| account_type | text null | CHECK in (personal, agent, merchant) or null |
| instructions_bn, instructions_en | text null | both required when manual and enabled (CHECK) |
| fee_type | text not null default 'none' | CHECK in (none, fixed, percent) |
| fee_value | integer not null default 0 | fixed: paisa; percent: basis points; CHECK >= 0 and (fee_type = 'none' -> 0) |
| enabled, sort_order, updated_at | as today | |

## payments (rebuilt)
- `provider` text FK `payment_methods(code)` RESTRICT (replaces CHECK in a fixed list).
- `method_name` text null: snapshot of the method's English and Bangla name at placement, as `method_name_bn`, `method_name_en`; `merchant_number_snapshot` text null.
- `sender_number` text null (normalised `+8801...`), `transaction_id` text null stored normalised (upper case, trimmed, inner spaces removed); unique index `(provider, transaction_id) WHERE transaction_id IS NOT NULL` already exists and is the duplicate guard.
- `verified_by_user_id` text null FK user SET NULL, `verified_at` text null, `verify_note` text null.
- CHECK: manual charge (not COD) requires sender_number and transaction_id (enforced by API plus CHECK `provider = 'cod' OR kind = 'refund' OR (sender_number IS NOT NULL AND transaction_id IS NOT NULL)` evaluated for new rows; rows created by admin retry follow the same rule).
- CHECK: `status IN ('paid','failed') AND kind = 'charge' AND provider <> 'cod'` implies `verified_at IS NOT NULL` for rows created after this migration (marker via `created_at` not used; legacy rows exempt by migration backfilling `verified_at = paid_at`).

## orders
- add `payment_fee integer not null default 0 CHECK >= 0` (sale fact). Total becomes `subtotal - discount_amount + delivery_fee + payment_fee`; the SQL fragment in `lib/payments.ts` is the only definition and the audit query for the charge amount is updated.

## Normal form
- `payment_methods` columns depend on `code` only (3NF). Snapshots on `payments` are facts of the sale (README snapshot section extended). `payment_fee` depends on the order key only, not on `provider` (the rule can change).

## Migration notes
Existing rows with provider `cod|bkash|nagad` map 1:1 to seeded method codes; guard: every `payments.provider` exists in `payment_methods`. Existing paid bKash/Nagad payments get `verified_at = paid_at`.

## Audit queries (no rows)
- payments whose provider is missing in methods (impossible with FK, kept for the migration).
- charge amount differs from order total including payment fee.
- duplicate normalised transaction IDs per provider.

## Confirm gate and COD switch

- Trigger `order_events_confirm_requires_payment`: aborts an insert with `to_status = 'confirmed'` when the order has a charge with `provider` of kind manual and `status = 'pending'`.
- Switch to COD: failed charge row kept; new charge `provider = 'cod'`, amount = `subtotal - discount + delivery_fee` (without payment fee); `orders.payment_fee` set to 0; recorded as an order event note. `payment_fee` is therefore not immutable for orders whose manual payment failed; this is the only permitted update and is documented in the README.
