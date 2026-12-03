# Implementation Plan: MVP readiness

**Branch**: `004-mvp-readiness` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Add an `idempotency_keys` table and a placement service shared by storefront and admin; rate limit public routes with a D1-backed fixed-window counter (reusing the Better Auth `rate_limit` pattern but our own table, since the library's is for auth); add admin customers routes and pages; add a phone-order create route and page that reuse the storefront placement code extracted to `lib/place-order.ts`; add a print route; add startup config validation and deployment docs.

## Technical Context

Same stack. Existing: `modules/storefront/index.ts` (`postOrderRoute`, `diagnoseOrderFailure`, `MAX_ORDER_ATTEMPTS`), `modules/admin/index.ts` (orders), `customers` and `addresses` schema, `wrangler.jsonc`, `index.ts` (CORS), `config/open-api.config.ts`, README runbook. Rate limiting: Workers has no built-in per-key counter without Durable Objects or the Rate Limiting binding; the plan uses the Workers Rate Limiting binding (`ratelimits` in wrangler.jsonc) for the IP limit and a D1 counter for the per-phone limit. Verify against current Cloudflare docs (context7) at implementation.

## Constitution Check

| Principle | Result |
| --- | --- |
| I | Idempotency table holds a request hash and the order id (a reference, not a copy). Customer order count and spend are derived, never stored. PASS |
| III | Dhaka date on the invoice from `lib/time.ts`; key expiry in UTC. PASS |
| IV | Key insert and order batch are one `db.batch`; the unique key makes the second concurrent request fail and re-read the first. PASS |
| V | Customers list and detail order history use the list contract. PASS |
| VI | `customers` already maps to `order` in `requiredFor`; the phone-order route is under `/admin/orders`. PASS |
| VII | New namespaces `admin.customers`, `admin.invoice`, `storefront.errors.rateLimited`. PASS |
| XI | Migration adds `idempotency_keys`, `rate_limit_counters`, widens `orders.channel` CHECK (rebuild of `orders` with children via copy-to-backup, careful). PASS with risk |
| XII | Secrets validation at startup. PASS |

## Project Structure

```text
specs/004-mvp-readiness/ spec.md plan.md data-model.md tasks.md contracts/api.md

apps/api/migrations/<ts>_mvp_readiness.sql
apps/api/src/database/schema/idempotency.schema.ts       # idempotency_keys, rate_limit_counters
apps/api/src/database/schema/order.schema.ts             # channel adds "phone"
apps/api/src/lib/place-order.ts                          # extracted from storefront postOrderRoute, used by both
apps/api/src/lib/idempotency.ts, lib/rate-limit.ts
apps/api/src/middleware/rate-limit.ts                    # applied to public routes
apps/api/src/config/env.ts                               # Zod env validation, fail fast
apps/api/src/modules/storefront/index.ts                 # key header, uses place-order
apps/api/src/modules/admin/index.ts                      # customers list/detail/status, POST /admin/orders
apps/api/wrangler.jsonc                                  # ratelimits binding, vars per env
apps/web/src/routes/customers.index.tsx, customers.$customerId.tsx
apps/web/src/routes/orders.new.tsx                       # phone order
apps/web/src/routes/orders.$orderId.invoice.tsx          # print layout (print CSS, no chrome)
apps/storefront/components/CheckoutClient.tsx, lib/storefront-api.ts  # key per attempt, 429 message
docs/deployment.md                                       # secrets, domains, order of deploy; links README runbook
packages/i18n/src/messages/admin.ts + storefront messages
```

## Phases

1. Foundation: migration (channel rebuild is the risky part), env validation.
2. US1 idempotency and extract place-order (with tests).
3. US2 rate limits.
4. US3 customers.
5. US4 phone orders, US8 invoice (with BIN field).
6. US5 line edits, US6 returns, US7 gross profit (after 001 cost snapshot).
7. US9 deployment docs and staging dry run of the README runbook.
8. E2E for every story, bn and en, phone width, print preview.

## Complexity Tracking

| Violation | Why | Rejected simpler |
| --- | --- | --- |
| Two rate-limit mechanisms (binding and D1) | binding limits per IP cheaply; per-phone key needs data | D1 for all: write per request on a hot path |

## Additions from decisions.md

```text
apps/api/src/database/schema/return.schema.ts            # order_returns, order_return_items
apps/api/src/lib/order-edit.ts                           # edit lines: guarded batch, stock, totals, fee repricing, event
apps/api/src/lib/returns.ts                              # proportional refund, disposition, stock rows
apps/api/src/lib/profit.ts                               # gross profit SQL fragments (Dhaka day), used by reports
apps/api/src/modules/admin/index.ts                      # PATCH /admin/orders/:id/items, POST /admin/orders/:id/returns, GET /admin/analytics/profit
apps/web/src/routes/orders.$orderId.tsx                  # edit mode for pending orders, Return dialog
apps/web/src/routes/reports.tsx                          # Gross profit section
```

- Drop `delivery_slot` from schema, API, storefront checkout (`CheckoutClient.tsx`) and the order pages; the ETA from the zone is shown instead.
- Constitution check: returns and edits are single D1 batches (IV); profit is derived (I); money in paisa with half-up proportional split (II); reports use Dhaka days (III); `report.read` unchanged (VI).
- Phone orders no longer take a delivery slot.
- Store profile gets `bin_number` (`settings.schema.ts`, `settings/store` admin route and page, `docs`); invoice prints it when set. Edit route takes `removePromo` confirmation. Returns route takes optional `refundAmount` and `refundOverrideReason`.
