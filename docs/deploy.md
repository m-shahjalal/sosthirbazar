# Deploy

## Environments

| Trigger | GitHub environment | Wrangler env | D1 | R2 | Hostnames (api / admin / storefront) |
|---|---|---|---|---|---|
| push to `dev` | dev | dev | sosthirbazar-db-dev | sosthirbazar-media-dev | dev-api / dev-admin / dev `.sosthirbazar.com` |
| push to `main` | staging | staging | sosthirbazar-db-staging | sosthirbazar-media-staging | staging-api / staging-admin / staging |
| Release published (targets `main`) or manual | production | production | sosthirbazar-db-production | sosthirbazar-media-production | api / admin / www |

Workers: `sosthirbazar-api-<env>`, `sosthirbazar-web-<env>`, `sosthirbazar-storefront-<env>` (Cloudflare account "Odoi").
D1 ids are in `apps/api/wrangler.jsonc`. Each deploy runs: D1 migrations, API deploy plus `/health` check, then web and storefront.

## GitHub environment configuration (dev, staging, production)

Secrets (repo level is fine for both): `CLOUDFLARE_API_TOKEN` (Workers, D1, R2 edit), `CLOUDFLARE_ACCOUNT_ID` = `ec5564be0e9be0f8bbd8c5555d6cd013`.

Variables per environment (build-time inlined, not secret):
- `API_URL` e.g. `https://staging-api.sosthirbazar.com`
- `STOREFRONT_URL` e.g. `https://staging.sosthirbazar.com`

Create environments `staging` and `production` (only `dev` exists). Add required reviewers on `production`.

## Worker secrets (set once per env, not in CI)

`npx wrangler secret put <NAME> --env <dev|staging|production>` from `apps/api`:
- `BETTER_AUTH_SECRET` (required, 32+ random chars)
- `PREVIEW_SECRET` (32+ chars, homepage preview links)
- `META_ACCESS_TOKEN` (Meta Conversions API)
- `TIKTOK_ACCESS_TOKEN` (optional)
- `GA4_API_SECRET` (optional)
- `CF_PURGE_TOKEN` (optional, Cache Purge permission; also set var `CF_ZONE_IDS`)
- `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN` (only when `CUSTOMER_LOGIN` is enabled with `SMS_PROVIDER=webhook`)

Non-secret vars live in `apps/api/wrangler.jsonc`. `CUSTOMER_LOGIN=off` until an SMS provider is chosen.

## Manual Cloudflare steps remaining

1. Verify the `sosthirbazar.com` zone is in account Odoi and the hostnames above are free (workers use custom domains; adjust `wrangler.jsonc` and `apps/*/cloudflare.config.ts` if not).
2. Create the workers' secrets listed above before the first deploy (the API answers 500 CONFIG_INVALID in staging/production without them). Wrangler creates the workers on first deploy; secrets can be set after the first deploy then.
3. Confirm the API token can edit Workers, D1, R2 and custom domains on Odoi.
4. Create the first owner: `pnpm --filter @bagdad/api auth:create-owner -- --email you@x.com --name "You" --remote` (against the right env).
5. Enable Image Resizing on the zone, then set `IMAGE_RESIZING` to `on`.

## Releasing

- Dev: merge or push to `dev`.
- Staging: merge to `main` (CI must be green).
- Production: create a GitHub Release with a tag (for example `v1.2.0`) targeting `main`, or run the Deploy workflow manually from `main`.
- Roll back: `npx wrangler rollback --env <env>` in `apps/api` (and the same for web or storefront workers); database: `wrangler d1 time-travel restore` (restore point is printed in the deploy log).

Migrations are forward-only and run before the new code ships, so keep them backward compatible with the previous release.
