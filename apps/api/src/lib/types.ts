import type { D1Database, R2Bucket } from "@cloudflare/workers-types"
import type { OpenAPIHono } from "@hono/zod-openapi"

export interface Bindings {
  DB: D1Database
  BUCKET: R2Bucket
  /** development (default), staging or production. The last two validate the configuration (config/env.ts). */
  ENVIRONMENT?: string
  CORS_ORIGIN?: string
  /** When set, requests carrying the same value in `x-rate-limit-bypass` skip the public rate limits. For tests and load scripts only. */
  RATE_LIMIT_BYPASS_TOKEN?: string
  /** Meta Conversions API token. A Worker secret (`wrangler secret put META_ACCESS_TOKEN`), never stored in the database. */
  META_ACCESS_TOKEN?: string
  /** Better Auth signing secret. A Worker secret (`wrangler secret put BETTER_AUTH_SECRET`), 32+ random chars. */
  BETTER_AUTH_SECRET: string
  /** Public base URL of this API, used for cookies and redirects. Default http://localhost:4000. */
  BETTER_AUTH_URL?: string
  /** Optional cookie domain (e.g. .example.com) when the admin and API are sibling subdomains. */
  AUTH_COOKIE_DOMAIN?: string
  /** Customer SMS provider: `console` (development only) or `webhook`. Staging and production must set a real one or CUSTOMER_LOGIN=off. */
  SMS_PROVIDER?: string
  /** Webhook provider: the endpoint and bearer token. Worker secrets. */
  SMS_WEBHOOK_URL?: string
  SMS_WEBHOOK_TOKEN?: string
  /** `off` disables storefront customer login (the OTP routes answer 404). */
  CUSTOMER_LOGIN?: string
}

export type AppEnv = {
  Bindings: Bindings
  Variables: { requestId: string }
}

export type AppHono = OpenAPIHono<AppEnv>
