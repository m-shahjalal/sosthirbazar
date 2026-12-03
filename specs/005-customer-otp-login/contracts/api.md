# API contract: customer account

Base: the API origin. All bodies JSON. Errors are `{ error, code, requestId? }`; 429 carries `Retry-After`.
Cookie `sosthirbazar_customer` (HttpOnly, SameSite=Lax, Path=/, 30 days) is set by verify and read only by `/account`.
CORS: credentials allowed for `CORS_ORIGIN`. State changing routes (POST, PATCH) reject a request whose `Origin` is
sent and is not in `CORS_ORIGIN` (403 `FORBIDDEN`). When `CUSTOMER_LOGIN=off` every `/account/otp/*` route answers 404
`CUSTOMER_LOGIN_DISABLED` and the others answer 401.

## POST /account/otp/send

Body `{ phone: string, lang?: "bn" | "en" }` (default bn). `phone` accepts any form `normalizePhone` accepts.

- 200 `{ sent: true, expiresInSeconds: 300, resendInSeconds: 60 }` (same for known and unknown numbers)
- 400 `BAD_REQUEST` invalid number
- 403 `FORBIDDEN` blocked customer
- 429 `RATE_LIMITED` (per phone or per client) or `OTP_COOLDOWN` (resend within 60 s) or `OTP_LOCKED`; all with `retryAfter`
- 502 `SMS_FAILED` the provider failed; nothing is kept, retry after `retryAfter` (30)

## POST /account/otp/verify

Body `{ phone: string, code: string }` (`code` is 6 digits, Bangla digits accepted).

- 200 `{ customer: { id, name, phone, email } }` and `Set-Cookie: sosthirbazar_customer=...`
- 400 `OTP_INVALID` `{ attemptsLeft }` wrong code or no active code; `OTP_EXPIRED`
- 403 `FORBIDDEN` blocked customer
- 429 `OTP_LOCKED` (5 wrong codes, `retryAfter`) or `RATE_LIMITED`

Under parallel verify of the right code exactly one request succeeds with a session; the others get `OTP_INVALID`.

## GET /account/me

200 `{ customer: { id, name, phone, email } }`; 401 `UNAUTHENTICATED`. Only a customer session counts: an admin
cookie gives 401.

## PATCH /account/me

Body `{ name: string (2..120) }`. 200 `{ customer }`.

## POST /account/logout

Deletes the session row and clears the cookie. 200 `{ ok: true }` (also without a session).

## GET /account/orders

List contract: `?page&pageSize&sort&q&status`. Sort ids `placedAt`, `amount`. `q` matches the order number.
200 `{ rows: [{ orderNumber, orderStatus, paymentStatus, totalAmount, placedAt, itemCount }], total, all, facets: { status } }`.
Money in taka.

## GET /account/orders/{orderNumber}

200 the same body as `GET /storefront/orders/{orderNumber}`; 404 when the order belongs to another customer.

## GET /account/addresses

200 `{ addresses: [{ id, label, addressLine1, addressLine2, postalCode, isDefault, zoneId, zoneName, city }] }`.

## Other changes

- `GET /storefront/settings` adds `customerLogin: boolean`.
- `GET /admin/customers/{id}` adds `account: { hasAccount: boolean, createdAt: string | null }`. A customer set to
  `blocked` has their sessions deleted.
- `/admin/*` and `/media/upload` ignore the customer cookie (401). `/api/auth/get-session` is not rate limited.
