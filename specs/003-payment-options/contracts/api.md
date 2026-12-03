# Contracts: Payment options

Money in taka over HTTP; fee percent exposed as a decimal percent (1.5), stored as basis points.

## Admin settings (permission `settings`)
- GET `/admin/settings/payment-methods` -> `{ methods: [{ code, kind, nameBn, nameEn, merchantNumber, accountType, instructionsBn, instructionsEn, feeType, feeValue, enabled, sortOrder, paymentCount }] }`
- PUT `/admin/settings/payment-methods` replace the list (existing behaviour, richer body). 400 when an enabled manual method lacks number or instructions; 409 when removing a method with `paymentCount > 0` (use `enabled: false`).

## Storefront (public)
- GET `/storefront/settings` gains `paymentMethods: [{ code, kind, name, merchantNumber, accountType, instructions, feeType, feeValue }]` for the requested language (`?lang=bn|en`), enabled methods only, sorted.
- POST `/storefront/orders` body adds `payment: { method, senderNumber?, transactionId? }`. Response adds `paymentFee`, `totalAmount`, `payment: { method, status: "pending" }`.
  Errors: 400 invalid sender number or missing transaction ID; 400 method disabled or unknown; 409 `{ code: "DUPLICATE_TRANSACTION" }`.

## Admin orders (permission `order`)
- GET `/admin/orders/:id` payments include `methodName, merchantNumber, senderNumber, transactionId, status, verifiedBy, verifiedAt, verifyNote`.
- POST `/admin/orders/:id/payments/:paymentId/verify` body `{ status: "paid" | "failed", note? }`; only from `pending` (409 otherwise); writes an `order_events`-style note in the same batch.
- POST `/admin/orders/:id/payments` body `{ method, senderNumber, transactionId }` creates a new pending charge when no charge is pending or paid (retry after failed).

- POST `/admin/orders/:id/switch-to-cod` (permission `order.write`): allowed only when the latest charge is `failed` and manual; 409 otherwise. Response: updated payments and totals.
- Order status change to `confirmed` while a manual payment is pending returns 409 `{ code: "PAYMENT_UNVERIFIED" }`.
- Cancel after failed payment uses the existing `PATCH /admin/orders/:id/status` with `cancelled`.
- GET `/admin/orders` gains facet `awaitingPayment` (orders with a pending manual charge), sortable by `placedAt` asc; the dashboard card uses `pageSize=10`.
