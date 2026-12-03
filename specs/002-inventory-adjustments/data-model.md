# Data Model: Inventory adjustments

## variants (from 001)
- add `low_stock_threshold integer not null default 10`, `CHECK (low_stock_threshold >= 0)`.
- Level (derived, SQL fragment in `lib/variants.ts`): `out` when `stock_quantity <= 0` (a negative value is a backorder when `continue_selling = 1`); `low` when `<= low_stock_threshold`; else `in`.
- `lowStockThreshold` is also part of the `PUT /admin/products/{id}` variant body.
- Barcode lookup uses the existing unique index on `variants.barcode`; no new column.

## stock_movements
- add `actor_user_id text null` references `user(id)` ON DELETE SET NULL. Past rows stay null.
- `reason` set unchanged (`count, received, damaged, expired, correction, order, cancel, refund`); manual entry accepts the first five only (API rule); `stock_movements_reason_rules_check` already fixes signs. A `count` movement stores only the computed delta.
- Index `(actor_user_id)` not needed.

## Normal form
- `low_stock_threshold` depends on the variant key only. `actor_user_id` depends on the movement key only. Both 3NF. The stock redundancy row in the README now reads per variant: `variants.stock_quantity = sum(stock_movements.delta)` for the variant, audit via `/admin/stock/reconciliation`.

## Concurrency
A bulk adjustment is one `db.batch([ledgerInsert, update])` over `json_each(?)` (one bound parameter, no 100 parameter limit). A delta item updates `stock_quantity = stock_quantity + delta`, so concurrent writers add, never overwrite. A count item writes the ledger delta as `counted - stock_quantity` and sets `stock_quantity = counted` inside the same batch, so a concurrent change cannot make the final value differ from the count. `variants_stock_quantity_check` aborts the whole batch when a non-backorder variant would go below zero; the API then diagnoses the shortages from the data and answers 409.
