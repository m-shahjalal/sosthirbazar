# Tasks: Payment options

## Phase 1: Foundation

- [X] T001 Extend `schema/settings.schema.ts` (payment_methods) and `schema/payment.schema.ts`, add `payment_fee` to `schema/order.schema.ts`
- [X] T002 Generate migration; hand rewrite with copy-to-backup for `payments`; seed bKash, Nagad, Rocket (disabled) and COD; guards
- [X] T003 [P] `apps/api/src/lib/transaction-id.ts` and fee calculator with Vitest tests (basis points rounding)
- [X] T004 Update `lib/payments.ts` total and audit SQL; update README (tables, snapshot section, audit)

## Phase 2: US1 - settings (P1)

- [X] T005 [US1] Admin payment-methods GET/PUT with validation in `modules/admin/index.ts`
- [X] T006 [US1] `apps/web/src/routes/settings.payment.tsx` list and editor dialog (bn and en fields, fee, add method)
- [X] T007 [US1] bn + en strings

## Phase 3: US2 and US4 - checkout and duplicates (P1)

- [X] T008 [US2] Public methods in storefront settings route; order placement with payment, fee, duplicate diagnosis in `modules/storefront/index.ts`
- [X] T009 [US2] `apps/storefront/components/CheckoutClient.tsx` method picker, instructions, fields, fee line; confirmation page state
- [X] T010 [US4] Race test: two simultaneous orders with the same transaction ID, one wins, other gets 409
- [X] T011 [P] [US2] Contract tests for placement errors

## Phase 4: US3 - verification (P1)

- [X] T012 [US3] Verify and retry endpoints with actor and event note
- [X] T013 [US3] Payments card in `apps/web/src/routes/orders.$orderId.tsx` (verify paid or failed, retry); payment facet in `orders.index.tsx`

- [X] T012a [US3] Confirm gate in `lib/order-status.ts` plus trigger; tests for blocked and allowed confirm
- [X] T012b [US3] Switch-to-COD endpoint and "Switch to COD" / "Cancel order" buttons on a failed payment in `orders.$orderId.tsx`

## Phase 5: Polish and E2E

- [X] T014 E2E: configure bKash, order as customer in bn and en, verify as admin, duplicate attempt, refund path, phone width
- [X] T015 Fix any lint, type or flaky test seen along the way

- [X] T013a [US5] Awaiting-verification facet and dashboard card in `apps/web/src/routes/index.tsx`, bn and en, E2E
