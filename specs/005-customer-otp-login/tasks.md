# Tasks: Customer OTP login

## Phase 1: Foundation

- [X] T001 Back up local D1 to `scratchpad/before-005.sqlite`
- [X] T002 `schema/customer-auth.schema.ts` (challenges, sessions) and `customers.account_created_at`; `drizzle-kit generate --name customer_otp_login`; hand review (ADD COLUMN and CREATE TABLE only); rehearse on a scratch copy; apply to local; `generate` clean, `check` passes
- [X] T003 [P] `services/sms` (`SmsProvider`, console provider development only, webhook provider, factory) and `config/env.ts` rules (`SMS_PROVIDER`, `CUSTOMER_LOGIN`, secrets), `lib/types.ts`, wrangler vars, `.dev.vars.example`

## Phase 2: US1 sign in (P1)

- [X] T004 [US1] `lib/customer-auth.ts`: code generation, HMAC hash, send (cooldown, per phone and client limits, lock), verify (atomic attempts, one winner), session create and read, logout, purge
- [X] T005 [US1] `middleware/customer.ts` (`requireCustomer`, `sameOrigin`) and `modules/account/index.ts` (send, verify, me, patch me, logout); register in `modules/index.ts`; purge in the scheduled handler
- [X] T006 [P] [US1] Vitest for code format, hashing, lock and expiry rules, config validation, console provider refusal outside development
- [X] T007 [US1] Admin block revokes sessions; guard test that `/admin/*` rejects a customer cookie

## Phase 3: US1 and US2 orders, addresses, checkout (P1, P2)

- [X] T008 [US1] Extract `lib/storefront-order.ts`; `GET /account/orders` (list contract) and `/account/orders/{orderNumber}`; `GET /account/addresses`
- [X] T009 [US2] Checkout prefill (name, phone, default address and zone) when signed in; guest path unchanged

## Phase 4: Better Auth rate limit

- [X] T010 `customRules["/get-session"] = false`; verify no 429 under 150 calls and sign-in and password reset stay strict

## Phase 5: Storefront and admin UI

- [X] T011 [P] bn and en strings (`storefront.login`, `storefront.account`, `admin.customers.account*`)
- [X] T012 `lib/account-api.ts`, `/login`, `/account`, `/account/orders/[orderNumber]`, header entry, logout, `customerLogin` in settings
- [X] T013 [P] Admin customer detail shows account state (`hasAccount`, since)
- [X] T014 [P] `database/README.md` rows (normal form, deliberate redundancy note), docs/deployment.md SMS section

## Phase 6: Verification

- [X] T015 tsc (api, web, storefront), vitest, `drizzle-kit generate` no changes, `check`, integrity and foreign key checks
- [X] T016 `e2e_otp.py`: send and verify, wrong code, expiry, lockout, rate limits, guest order link, `/admin` rejects customer session, sign-out, parallel verify; all existing e2e pass
- [X] T017 Browser pass: login and My orders, bn and en, desktop and 390 px
- [X] T018 Clean up to baseline (18 products, 18 variants, stock 1120, ledger drift 0, order BG-339710, seed payment methods, no test users or customers)
