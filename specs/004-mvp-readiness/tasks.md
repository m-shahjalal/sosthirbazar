# Tasks: MVP readiness

## Phase 1: Foundation

- [X] T001 Add `schema/idempotency.schema.ts`; widen `orderChannels` in `schema/order.schema.ts`
- [X] T002 Generate migration; rewrite `orders` rebuild with copy-to-backup and guards; rehearse on a backup copy; `drizzle-kit check`
- [X] T003 [P] `apps/api/src/config/env.ts` Zod validation, wired in `index.ts`
- [X] T004 Extract `lib/place-order.ts` from `modules/storefront/index.ts` (pure move, existing tests stay green)

## Phase 2: US1 idempotency (P1)

- [X] T005 [US1] `lib/idempotency.ts` and the batch integration; replay, mismatch, in-progress paths
- [X] T006 [US1] Storefront sends `Idempotency-Key` per checkout attempt in `apps/storefront/lib/storefront-api.ts` and `CheckoutClient.tsx`
- [X] T007 [P] [US1] Tests: replay, different body, 100 parallel identical requests create one order

## Phase 3: US2 rate limits (P1)

- [X] T008 [US2] `lib/rate-limit.ts` and `middleware/rate-limit.ts`; `ratelimits` binding in `apps/api/wrangler.jsonc`; per-phone counter
- [X] T009 [US2] Storefront 429 message (bn and en) and `Retry-After` handling
- [X] T010 [P] [US2] Tests for window, retry-after, normal flow unaffected

## Phase 4: US3 customers (P2)

- [X] T011 [US3] `lib/customers.ts` aggregates; admin routes list, detail, orders, status
- [X] T012 [P] [US3] `apps/web/src/routes/customers.index.tsx` and `customers.$customerId.tsx`; nav entry

## Phase 5: US4 phone orders and US5 invoice (P2)

- [X] T013 [US4] POST `/admin/orders` using `place-order`; actor on first event
- [X] T014 [US4] `apps/web/src/routes/orders.new.tsx` (customer search, variant search, zone, promo, payment)
- [X] T015 [US8] `apps/web/src/routes/orders.$orderId.invoice.tsx` with print CSS for A4 and 80 mm; "Print invoice" button on the order detail
- [X] T016 [P] bn + en strings; Bangla font check in print preview

## Phase 5b: Edits, returns, profit (P2)

- [X] T013a [US5] `lib/order-edit.ts` with tests (stock release and take, promo recheck, fee repricing, pending guard)
- [X] T013b [US5] PATCH items route and edit mode UI in `orders.$orderId.tsx` with event shown in history
- [X] T013c [US6] Return schema and migration; `lib/returns.ts` with proportional refund tests; POST returns route; Return dialog (restock or damaged per line)
- [X] T013d [US7] `lib/profit.ts`, `GET /admin/analytics/profit`, Gross profit section in `reports.tsx`, verified against a hand-calculated 20-order sample
- [X] T013e Remove `delivery_slot` from schema, API and storefront checkout

## Phase 6: US9 production (P1)

- [X] T017 [US9] `docs/deployment.md`: secrets, variables, domains, CORS and auth origins, R2, deploy order; link the README runbook
- [ ] T018 [US9] Dry run on staging: migrations list, apply, verify queries, smoke test, rollback bookmark (no staging exists yet; the migration was rehearsed on a scratch copy of local D1 and applied locally, no remote migration was run)
- [X] T019 [US9] Pre-launch checklist (owner account, delivery zones, store profile, payment methods, tracking IDs)

## Phase 7: E2E and polish

- [X] T020 E2E all stories in bn and en at desktop and phone width; fix lint, type, test and pixel issues found

- [X] T013f [US5] Promo removal warning and confirmation in the edit API and UI; event note
- [X] T013g [US6] Refund suggestion rules (whole-order delivery fee), override with reason
- [X] T015a [US8] `bin_number` in store profile settings and invoice


## Reconciliation with the code (implementation notes)

- Rate limits use D1 fixed-window counters for every limit (client, phone, validate, lookup): the Workers Rate Limiting binding only has 10 and 60 second periods, which cannot express 5 per 10 minutes or 5 per hour. Local tests skip limits with `RATE_LIMIT_BYPASS_TOKEN`.
- Idempotency claims the key first (row with a null order id) and sets the order id in the order batch, so parallel identical requests create one order and the losers wait briefly and replay it. Failed placements release the key. Rate limits count only requests that create (a replay is free).
- Config: the existing `CORS_ORIGIN` var is kept (it also feeds Better Auth) instead of `ADMIN_ORIGIN` / `STOREFRONT_ORIGIN`; `ENVIRONMENT` switches validation on. No `R2_PUBLIC_URL`: media is served by the API.
- The invoice route is `orders_.$orderId.invoice.tsx` (the underscore keeps it from nesting under the order page, which has no outlet).
- `payments.return_id` links a refund to its return. A partial refund keeps the payment status `paid`; it becomes `refunded` when refunds cover everything paid.
- Damaged units write no ledger row (ledger `damaged` rows may not carry an order id); the write-off is the `damaged` disposition of the return line.
- The delivered to refunded status change restocks only what was not already returned.
- Line edits are refused when a charge was already paid (PAYMENT_ALREADY_PAID).
