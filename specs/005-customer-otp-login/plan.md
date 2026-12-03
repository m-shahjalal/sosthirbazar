# Implementation Plan: Customer OTP login

**Branch**: `005-customer-otp-login` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Customers sign in on the storefront with a Bangladeshi mobile number and a 6 digit SMS code. A verified code
creates a customer session (cookie) that only the `/account` routes understand. Past guest orders are listed
because orders already reference `customers` by the normalised phone; nothing is copied. Guest checkout is
unchanged. The SMS provider sits behind an adapter interface with a console provider for development and a generic
HTTP webhook provider as the first real adapter; the vendor is chosen later.

## Technical Context

Same stack (Hono + Drizzle on D1, vinext storefront on Vite, TanStack Start admin). Read before planning:
`auth/index.ts` (Better Auth, admin plugin, owner/staff, database rate limit), `auth/guard.ts`, `config/env.ts`,
`lib/place-order.ts` (upserts `customers` by phone), `lib/phone.ts` (`normalizePhone`), `lib/rate-limit.ts`
(fixed window counters), `modules/storefront/index.ts` (public order lookup), `modules/admin/customers.ts`.

### Research: Better Auth phoneNumber plugin or custom?

Checked `better-auth@1.7` types and source (`plugins/phone-number`).

- The plugin adds `phoneNumber` and `phoneNumberVerified` columns to the **same `user` table** the admin uses, and
  creates sessions in the same `session` table with the same cookie. A customer would be an admin `user` row whose
  `role` defaults to `staff` (the admin plugin `defaultRole`). That makes "customers can never get owner or staff"
  a matter of remembering to patch every code path, and a customer cookie would pass `getSession` in `requireAuth`.
- A second Better Auth instance (own `basePath`, `cookiePrefix`, `modelName`) would need its own `user`, `session`,
  `account`, `verification` tables; the OTP is kept in `verification` and rate limits per phone are not built in.
- Our own flow needs two small tables, is about 250 lines, hashes the code (HMAC), has atomic attempt counting and
  one winner under parallel verify, and reuses `customers` as the identity (no second identity table).

**Decision**: custom OTP and session in their own tables, own cookie `sosthirbazar_customer`. Isolation is structural: the
admin guard only reads Better Auth sessions (table `session`), the customer guard only reads `customer_sessions`.
No code path writes to `user`. Rejected: phoneNumber plugin on the shared tables (weaker isolation), second Better
Auth instance (four more tables for no benefit).

### Decisions

- Code: 6 digits, lifetime 5 minutes, 5 wrong attempts per code, then 15 minutes lockout for that phone.
- Send: resend cooldown 60 s, 3 sends per phone per 10 minutes, 10 sends per client per hour. Verify: 30 per client per
  10 minutes. Counters reuse `rate_limit_counters` (`lib/rate-limit.ts`); `RATE_LIMIT_BYPASS_TOKEN` skips only these
  counters (never attempts or lockout).
- Session: 30 days, random 32 byte token in an HttpOnly, SameSite=Lax cookie (`Secure` on https, `Domain` =
  `AUTH_COOKIE_DOMAIN` when set); only its SHA-256 is stored. Logout deletes the row. Blocking a customer deletes
  their sessions and the guard refuses blocked customers.
- A phone with no customer row gets one at first verification (name = the number, editable).
- Enumeration: `send` answers the same for known and unknown numbers; a blocked customer is refused at send and verify.
- CSRF: state changing `/account` routes require an `Origin` header that is in `CORS_ORIGIN` when one is sent.
- Saved addresses: read only list of the customer's `addresses` (created by orders), used to prefill checkout.
- SMS provider: `SmsProvider { send({ to, text }) }`. `console` (development only: the provider constructor refuses
  any other `ENVIRONMENT`, and nothing else ever logs a code) and `webhook` (POST JSON to `SMS_WEBHOOK_URL`, bearer
  `SMS_WEBHOOK_TOKEN`). Config: development defaults to console. Staging and production must set either a real
  `SMS_PROVIDER` (with its secrets) or `CUSTOMER_LOGIN=off`; `console` is rejected there (`config/env.ts`).
  `CUSTOMER_LOGIN=off` makes `/account/otp/*` answer 404 `CUSTOMER_LOGIN_DISABLED` and hides the login link.
- Better Auth rate limit fix: `customRules["/get-session"] = false` (the admin SSR checks the session on every page);
  sign-in stays 5 per minute, password reset 3 per 5 minutes.

## Constitution Check

| Principle | Result |
| --- | --- |
| I | Two new tables and one column, each in the README normal-form table. `customers.account_created_at` cannot be derived (sessions expire) and is listed as a fact with its reason. Orders for the customer are derived by `customer_id`, not copied. PASS |
| II | No money columns; order totals reuse `orderMoney`. PASS |
| III | All new timestamps are ISO UTC from `nowIso()` or the column default. PASS |
| IV | Challenge consumption is one guarded `UPDATE ... RETURNING` then one guarded `DELETE ... RETURNING`; session creation and `account_created_at` are one `db.batch`. CHECKs on attempts and hash length. PASS |
| V | `GET /account/orders` takes `?page&pageSize&sort&q&status` and returns `{ rows, total, all, facets }`. PASS |
| VI | Customer routes are not admin resources and are not in `requiredFor`; the `/admin` guard stays Better Auth only. No new role. PASS |
| VII | New `storefront.account` and `storefront.login` namespaces in bn and en; `admin.customers.account*` keys. PASS |
| VIII | The admin change uses existing `@sosthirbazar/ui` badge and card. The storefront has its own Tailwind components today (it does not depend on `@sosthirbazar/ui`); the new pages follow the existing storefront classes. See Complexity Tracking. PASS with note |
| IX | Admin customer detail adds a card row, no new patterns. PASS |
| X | `e2e_otp.py` plus a browser pass in bn and en at desktop and 390 px. PASS (planned) |
| XI | `drizzle-kit generate`, hand review, ADD COLUMN and CREATE TABLE only (no rebuild, no DROP), rehearsal on a copy, `generate` clean and `check` green. PASS |
| XII | OTP and session secrets: the code is hashed, the session token is hashed, the signing key is the Worker secret `BETTER_AUTH_SECRET`; `SMS_WEBHOOK_TOKEN` is a Worker secret. Zod on every body. PASS |
| XIII | No em dashes. PASS |

## Project Structure

```text
specs/005-customer-otp-login/ spec.md plan.md data-model.md tasks.md contracts/api.md

apps/api/migrations/<ts>_customer_otp_login.sql                # 2 tables, 1 column
apps/api/src/database/schema/customer-auth.schema.ts           # customer_otp_challenges, customer_sessions
apps/api/src/database/schema/customer.schema.ts                # + account_created_at
apps/api/src/services/sms/{index,console,webhook}.ts           # SmsProvider, factory
apps/api/src/lib/customer-auth.ts                              # code, hashing, send, verify, sessions (+ tests)
apps/api/src/lib/storefront-order.ts                           # order detail read shared by tracking and /account
apps/api/src/middleware/customer.ts                            # requireCustomer, sameOrigin
apps/api/src/modules/account/index.ts                          # /account routes
apps/api/src/modules/index.ts, config/env.ts, lib/types.ts, lib/rate-limit.ts, index.ts (purge)
apps/api/src/auth/index.ts                                     # get-session not rate limited
apps/api/src/modules/admin/customers.ts                        # hasAccount in detail; block revokes sessions
apps/api/src/database/README.md, wrangler.jsonc, .dev.vars.example
apps/storefront/app/login/page.tsx, app/account/page.tsx, app/account/orders/[orderNumber]/page.tsx
apps/storefront/components/{LoginClient,AccountClient,AccountOrderClient}.tsx, Header.tsx, CheckoutClient.tsx
apps/storefront/lib/account-api.ts, lib/storefront-api.ts (settings.customerLogin)
packages/i18n/src/messages/storefront.ts, admin.ts
apps/web/src/routes/customers.$customerId.tsx
```

## Phases

1. Foundation: schema, migration (rehearsed), SMS adapter, config validation.
2. US1: OTP send and verify, sessions, logout, `/account/me`.
3. US1/US2: orders list and detail, addresses, checkout prefill.
4. Better Auth `get-session` rate limit fix.
5. Storefront pages and strings; admin detail.
6. Tests (vitest), `e2e_otp.py`, existing e2e, browser pass, baseline cleanup.

## Complexity Tracking

| Violation | Why | Rejected simpler |
| --- | --- | --- |
| Custom OTP and sessions instead of the Better Auth plugin | Structural isolation from admin sessions; no shared `user` table | phoneNumber plugin on shared tables |
| Storefront pages not built from `@sosthirbazar/ui` | The storefront has no dependency on it and uses its own Tailwind components | Adding the admin kit to the storefront bundle |
