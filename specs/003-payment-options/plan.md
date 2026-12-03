# Implementation Plan: Payment options

**Branch**: `003-payment-options` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Fee is optional (default none) and shown as its own order line. Add the verify gate (an order with a pending manual payment cannot move to `confirmed`) and the failed-payment actions (switch to COD, or cancel with stock restore). Extend the existing `payment_methods` table (today: code, enabled, sort_order) with names, kind, merchant number, account type, instructions and fee rule; widen `payments.provider` from the fixed enum `cod|bkash|nagad` to a foreign key to `payment_methods.code`; add sender number, verification fields and a snapshot to `payments`; add the order-level `payment_fee` as a sale fact; extend checkout, order placement and the admin order Payments card.

## Technical Context

Same stack as 001. Existing code: `apps/api/src/database/schema/payment.schema.ts`, `settings.schema.ts` (payment_methods), `lib/payments.ts` (derived status), storefront `postOrderRoute`, web `settings.payment.tsx`, storefront `CheckoutClient.tsx`. Unique index `uq_payments_provider_txn` already exists on `(provider, transaction_id)`.

## Constitution Check

| Principle | Result |
| --- | --- |
| I | Method name and merchant number snapshot on the payment is a sale fact (written at placement, never updated). `orders.payment_fee` is a sale fact like `delivery_fee`. The fee rule lives only in `payment_methods`. Transaction ID is normalised on write so the unique index is the duplicate guard. PASS |
| II | Fee fixed amount in paisa; percent stored as integer basis points (150 = 1.5 percent), rounded half up in paisa. PASS |
| III | `verified_at` ISO UTC. PASS |
| IV | Placement batch inserts the charge with transaction ID; a unique violation aborts the whole order and is diagnosed as `duplicate_transaction`. Verification is a guarded `UPDATE ... WHERE status = 'pending'` plus an `order_events` note in one batch. PASS |
| VI | No new resource; reuse `settings` and `order`. PASS |
| VII | Instructions are stored as bn and en columns; UI strings bn and en. PASS |
| XI | Table rebuild of `payments` (provider CHECK removed) via copy-to-backup; `payment_methods` ALTER ADD plus rebuild for the new CHECKs. PASS |

## Project Structure

```text
specs/003-payment-options/ spec.md plan.md data-model.md tasks.md contracts/api.md

apps/api/migrations/<ts>_payment_options.sql           # generated, hand rewritten (copy-to-backup for payments)
apps/api/src/database/schema/settings.schema.ts        # payment_methods columns
apps/api/src/database/schema/payment.schema.ts         # provider FK, new columns, remove paymentMethods enum constant usage
apps/api/src/database/schema/order.schema.ts           # payment_fee
apps/api/src/lib/payments.ts                           # derived total includes payment_fee; fee calculator
apps/api/src/lib/transaction-id.ts                     # normalise
apps/api/src/modules/storefront/index.ts               # GET /storefront/settings payment methods (public fields only); order placement
apps/api/src/modules/admin/index.ts                    # settings/payment-methods CRUD; POST /admin/orders/:id/payments/:paymentId/verify and /charges
apps/api/src/database/README.md
apps/web/src/routes/settings.payment.tsx               # list + editor dialog
apps/web/src/routes/orders.$orderId.tsx                # Payments card: verify, retry
apps/web/src/routes/orders.index.tsx                   # payment facet shows methods
apps/storefront/components/CheckoutClient.tsx          # method picker, instructions, fields
apps/storefront/lib/storefront-api.ts, app/orders/[orderNumber]/page.tsx
packages/i18n/src/messages/admin.ts + storefront messages
```

## Phases

1. Schema and migration (seed bKash, Nagad, Rocket disabled with empty number; COD enabled).
2. API: settings CRUD with validation; public methods in storefront settings; fee calculator tests; order placement with method, sender, transaction ID; duplicate diagnosis.
3. Admin UI: settings editor; order verification.
4. Storefront checkout and confirmation.
5. E2E: full manual payment loop, duplicate, race, bn and en, phone width.

## Complexity Tracking

| Violation | Why | Rejected simpler |
| --- | --- | --- |
| Basis points column for percent fee | exact integer maths | real number: float drift in money |

## Additions from decisions.md

- Confirm gate: the transition code in `lib/order-status.ts` and the admin status route refuse `pending -> confirmed` while a manual charge is pending (409 `PAYMENT_UNVERIFIED`); a DB trigger on `order_events` insert with `to_status = 'confirmed'` backs it up.
- Failed manual payment: `POST /admin/orders/:id/switch-to-cod` creates a COD charge, sets `orders.payment_fee = 0` (the fee belonged to the manual method) in one batch with an event note; cancel uses the existing cancel path (stock restored via ledger).
- Default fee `none`; seeded methods have `fee_type = 'none'`.
- Open item: auto-cancel timeout is not decided (see spec).
- Dashboard card: `GET /admin/orders?awaitingPayment=1` (facet on the list contract) used by `apps/web/src/routes/index.tsx`; no scheduled cancellation job.

## Reconciliation with the code as built (2026-12-03)

Features 001 and 002 changed the code the plan was written against. What was built differs as follows.

- **Schema.** `payment_methods` moved into `payment.schema.ts` (the `paymentMethods` constant array is gone; `payments.provider` is a foreign key to `payment_methods.code`, `RESTRICT`). `orders.payment_fee` was added with `ALTER TABLE ... ADD COLUMN` plus its CHECK, because the drizzle-kit rebuild of `orders` would `DROP TABLE orders` and fire `ON DELETE CASCADE` into items, events and payments on D1 (same approach as `20261203085210_inventory_adjustments.sql`). `payments` and `payment_methods` have no children and were rebuilt through `_b_*` copies with guards. Migration: `20261203091402_payment_options.sql`.
- **Seeds.** Existing `bkash` and `nagad` are kept but disabled (an enabled manual method now needs a number, account type and both instructions); `rocket` is added disabled; `cod` keeps its flag.
- **Total.** `orderTotalSql` in `lib/payments.ts` includes `payment_fee`; `settleOnDelivery` only settles pending COD charges and snapshots the COD name.
- **Gate.** `allowedTransitions(status, paymentStatus, awaitingPayment)` drops `confirmed` while a manual charge is pending or the payment failed. The PATCH status route answers 409 `PAYMENT_UNVERIFIED` (pending) or `PAYMENT_FAILED` (failed) before the generic `INVALID_TRANSITION`; the trigger `order_events_confirm_requires_payment` backs up the pending case. Cancelling an order cancels its pending manual charge so it leaves the awaiting list.
- **Code layout.** Payment settings, verify, retry and switch live in `modules/admin/payments.ts` (mounted beside inventory); method rules in `lib/payment-methods.ts`; fee in `lib/payment-fee.ts`; TrxID in `lib/transaction-id.ts`; the shared checkout choice in `lib/payments.ts` (`resolvePaymentChoice`).
- **Contracts.** The PUT list is the whole list (cod required) and a method left out is deleted when it has no payments (409 `METHOD_IN_USE` otherwise); sort order is the list order. `GET /storefront/settings` returns both languages (`nameBn/nameEn`, `instructionsBn/instructionsEn`) instead of a `?lang` filter, because the shop switches language in the browser without a reload. `POST /storefront/orders` keeps `payment` optional (default cash on delivery) so existing callers work. The admin order list rows carry `awaitingPayment` (method, TrxID, amount, time) and facets include `awaitingPayment` (`1`/`0`). Retry (`POST /admin/orders/:id/payments`) is allowed only while the order is pending and nothing is pending or paid, and replaces the order's fee with the new method's fee.
- **History notes.** Payment actions write `order_events` rows with `to_status` equal to the current status and a note key (`payment.verified`, `payment.failed`, `payment.retry`, `payment.switched_to_cod`, optional ` | text`); the admin UI translates the key.
- **Storefront.** The checkout and order pages were made bilingual (they were Bangla only) through `messages.storefront.checkout`, `.payment`, `.orderPage`, `.orderPayment`; server components read the language through `lib/server-lang.ts` and the new `@sosthirbazar/i18n/catalog` entry (no React import).
