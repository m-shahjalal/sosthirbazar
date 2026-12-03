# Contracts: MVP readiness

## Storefront
- POST `/storefront/orders`: required header `Idempotency-Key: <uuid>`. 201 first time, 200 on a replay with the same body (same JSON as the first response), 409 `{ code: "IDEMPOTENCY_KEY_REUSED" }` for a different body, 409 `{ code: "IN_PROGRESS" }`, 429 when limited.
- POST `/storefront/discounts/validate`, GET `/storefront/orders/:orderNumber` (lookup): 429 `{ error, code: "RATE_LIMITED" }` with `Retry-After` seconds.

## Admin customers (permission `order`)
- GET `/admin/customers`: list contract `?page&pageSize&sort(name,orders,spend,lastOrder)&q&status&hasOrders` -> `{ rows: [{ id, name, phone, email, status, orderCount, totalSpend, lastOrderAt }], total, all, facets }` (spend in taka).
- GET `/admin/customers/:id` -> customer, addresses (with zone), stats.
- GET `/admin/customers/:id/orders` list contract of their orders.
- PATCH `/admin/customers/:id` `{ status: "active" | "blocked", name?, email? }`.

## Admin phone orders (permission `order`)
- POST `/admin/orders` body: `{ customer: { id } | { name, phone }, deliveryZoneId, deliveryAddress, items: [{ variantId, quantity }], discountCode?, payment: { method, senderNumber?, transactionId? }, notes? }` plus `Idempotency-Key`. Same errors as storefront placement. Response `{ id, orderNumber }`. Channel set to `phone`; first `order_events` row carries the actor.
- GET `/admin/orders/:id/invoice` is not needed: the invoice page reads GET `/admin/orders/:id` and `/admin/settings/store-profile`.

## Config
Required variables, validated at startup (`config/env.ts`): `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ADMIN_ORIGIN`, `STOREFRONT_ORIGIN`, R2 bucket binding and `R2_PUBLIC_URL`, `META_ACCESS_TOKEN` (optional), D1 binding `DB`, rate limit bindings. Missing required values in `production` or `staging` fail the first request with a 500 naming the variable.

## Order line edit (permission `order.write`)
- PATCH `/admin/orders/:id/items` body `{ items: [{ variantId, quantity }], note? }` replaces the set of lines of a pending order (quantity 0 or omission removes; at least one line stays). 409 when the order is not pending, stock is short, or a promo no longer applies (message names the rule). Response: updated order. Writes an order event with actor.

## Returns (permission `order.write`)
- POST `/admin/orders/:id/returns` body `{ note?, items: [{ orderItemId, quantity, disposition: "restock" | "damaged" }] }`; only for `delivered` orders; 409 when quantity exceeds sold minus returned. Response: `{ returnId, refundAmount }` (taka). GET `/admin/orders/:id` gains `returns`.

## Gross profit report (permission `report`)
- GET `/admin/analytics/profit?from=YYYY-MM-DD&to=YYYY-MM-DD&groupBy=day|product|category` -> `{ totals: { revenue, cost, profit, marginPercent, unknownCostOrders }, rows: [...] }`, money in taka, dates Dhaka.

## Removed
- `deliverySlot` is removed from storefront order bodies and admin order responses.

- PATCH `/admin/orders/:id/items` accepts `removePromo: true`. Without it, an edit that invalidates the promo returns 409 `{ code: "PROMO_INVALID", reason, discountAmount }` (a warning, nothing saved); with it, the promo is removed and the event records it.
- POST `/admin/orders/:id/returns` accepts `refundAmount` (taka, optional override, must be >= 0 and <= amount paid) and `refundOverrideReason`; the response includes `suggestedRefund` and `refundAmount`.
- Store profile GET/PUT gains `binNumber` (nullable string).
