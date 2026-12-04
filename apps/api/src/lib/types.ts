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
  /** TikTok Events API access token. A Worker secret (`wrangler secret put TIKTOK_ACCESS_TOKEN`). Server-side TikTok events are off without it. */
  TIKTOK_ACCESS_TOKEN?: string
  /** GA4 Measurement Protocol API secret. A Worker secret (`wrangler secret put GA4_API_SECRET`). Server-side GA4 purchases are off without it. */
  GA4_API_SECRET?: string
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
  /** Cloudflare zone ids (comma separated) whose edge cache is purged by tag after an admin write. Unset: nothing is purged. */
  CF_ZONE_IDS?: string
  /** Cloudflare API token with the Cache Purge permission. A Worker secret. */
  CF_PURGE_TOKEN?: string
  /** Base URL of the Cloudflare API. Tests point it at a stub; unset means the real one. */
  CF_API_BASE?: string
  /** Signs homepage preview links (HMAC). A Worker secret, 32+ random characters. */
  PREVIEW_SECRET?: string
  /** `on` when Cloudflare Image Resizing is enabled on the zone (srcset uses /cdn-cgi/image); anything else: plain URLs. */
  IMAGE_RESIZING?: string
  /** Public origin of the storefront (used for preview links and canonical URLs in the admin). */
  STOREFRONT_ORIGIN?: string
}

export type AppEnv = {
  Bindings: Bindings
  Variables: {
    requestId: string
    /** Edge cache tags a public GET declares (`c.set("cacheTags", [...])`); the cache middleware sends them as `Cache-Tag`. */
    cacheTags?: string[]
    /** Epoch milliseconds of the next moment the response changes by itself (a schedule edge); the edge TTL never crosses it. */
    cacheUntil?: number
  }
}

export type AppHono = OpenAPIHono<AppEnv>
