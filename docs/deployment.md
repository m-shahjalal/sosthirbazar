# Deployment

How to deploy the API (Cloudflare Worker + D1 + R2), the admin app and the storefront. The remote D1 migration steps live in the runbook of `apps/api/src/database/README.md` ("Runbook: remote migration"); follow it for every release that has a new migration.

## Environments

`apps/api/wrangler.jsonc` has a local default (plain `wrangler dev`), `env.staging` and `env.production`. Bindings and vars are not inherited, so each environment lists its own D1 database, R2 bucket, vars and cron. Replace the `REPLACE_WITH_*` database ids and the `example.com` hosts first.

## Secrets and variables (API)

| Name | Kind | Staging / production value |
| --- | --- | --- |
| `ENVIRONMENT` | var | `staging` or `production`. Turns on startup validation. |
| `BETTER_AUTH_SECRET` | secret | 32+ random characters: `openssl rand -base64 32`, then `wrangler secret put BETTER_AUTH_SECRET --env <env>`. |
| `BETTER_AUTH_URL` | var | Public https URL of the API, for example `https://api.example.com` (turns on Secure cookies). |
| `CORS_ORIGIN` | var | Comma separated https origins of the admin and the storefront, nothing else. Also feeds the Better Auth trusted origins. |
| `AUTH_COOKIE_DOMAIN` | var, optional | `.example.com` when the admin and the API are sibling subdomains. |
| `META_ACCESS_TOKEN` | secret, optional | Meta Conversions API token. |
| `RATE_LIMIT_BYPASS_TOKEN` | never | Local tests only. Do not set it in staging or production. |
| `DB`, `BUCKET` | bindings | D1 database and R2 bucket of the environment. Media is served by the API at `/media/*`, so the bucket needs no public host. |

With `ENVIRONMENT` set to `staging` or `production` the API answers every request with `500 CONFIG_INVALID` naming the missing or invalid variable (secret shorter than 32 characters, http or localhost origin, missing binding) until it is fixed.

The admin build needs `VITE_API_URL` (the API URL); the storefront needs `NEXT_PUBLIC_API_URL` or `API_URL`.

## Domains

- API: `api.example.com` (Worker route or custom domain), https only.
- Admin: `admin.example.com`. Storefront: `www.example.com`.
- Put exactly the admin and storefront origins in `CORS_ORIGIN`. With the admin on a sibling subdomain set `AUTH_COOKIE_DOMAIN`.

## Order of a deploy

1. `wrangler d1 create sosthirbazar-db-<env>` and `wrangler r2 bucket create sosthirbazar-media-<env>` (first time), paste the ids into `wrangler.jsonc`.
2. Secrets: `wrangler secret put BETTER_AUTH_SECRET --env <env>` (and `META_ACCESS_TOKEN` if used).
3. Back up, list, apply and verify the D1 migrations (runbook). Apply them before the new API: an old API cannot read a new schema.
4. `wrangler deploy --env <env>` (this also registers the daily cron that purges expired idempotency keys and rate limit windows).
5. Create the owner: `pnpm --filter @sosthirbazar/api auth:create-owner -- --email you@x.com --name "You" --remote`.
6. Deploy the admin and the storefront with their API URLs.
7. Smoke test: sign in to the admin, place a storefront order, upload a product image, open the order, print its invoice.

## Rate limits and idempotency

Public routes are limited per client (the `cf-connecting-ip` header, set by Cloudflare) in D1 fixed windows: placing orders 5 per 10 minutes per client and 5 per hour per phone, promo validation 30 per minute, order lookup 20 per minute. Excess requests get `429` with `Retry-After`. Order placement requires an `Idempotency-Key` header (one per checkout attempt); a repeat within 24 hours returns the first order.

## Customer login (SMS)

Storefront customers sign in with a phone number and an SMS code (`/account/*`, spec 005). Staging and production ship with `CUSTOMER_LOGIN=off` (the login link is hidden and `/account/otp/*` answers 404) because no SMS vendor is chosen yet. To switch it on: set `SMS_PROVIDER=webhook` and the Worker secrets `SMS_WEBHOOK_URL` (https) and `SMS_WEBHOOK_TOKEN`, then remove `CUSTOMER_LOGIN`. The config check refuses staging and production that have neither a real provider nor `CUSTOMER_LOGIN=off`, and refuses the `console` provider (development only; it prints the code to the log). A vendor with another request shape is one new file in `apps/api/src/services/sms` registered in `providers`. The customer cookie `sosthirbazar_customer` follows `AUTH_COOKIE_DOMAIN` like the admin cookie; the storefront origin must be in `CORS_ORIGIN`.

## Pre-launch checklist

- [ ] Owner account created, a staff account if needed (roles: owner, staff).
- [ ] Delivery zones with fee, free-delivery threshold and ETA.
- [ ] Store profile (name, hotline, address) and the optional BIN / VAT number (printed on invoices only when set).
- [ ] Payment methods: cash on delivery on; mobile banking methods with merchant number, account type and bn/en instructions; fees off unless wanted.
- [ ] Products with variants, price, cost per item (needed for the profit report) and opening stock.
- [ ] Tracking IDs (Meta Pixel, Google Analytics) in Online store and Settings, `META_ACCESS_TOKEN` secret if the Conversions API is used.
- [ ] `ENVIRONMENT=production`, no localhost origin, `RATE_LIMIT_BYPASS_TOKEN` unset.
- [ ] D1 time-travel bookmark noted before the first real traffic.
