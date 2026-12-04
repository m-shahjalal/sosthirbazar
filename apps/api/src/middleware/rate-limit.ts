import type { MiddlewareHandler } from "hono"

import { createDb } from "../database/client"
import type { AppEnv } from "../lib/types"
import { hit, type Limit } from "../lib/rate-limit"
import { RateLimitedError } from "../lib/app-errors"

/** The caller's real address as Cloudflare saw it, or undefined (locally there is none). Safe to send to an ad platform. */
export function realClientIp(headers: Headers): string | undefined {
  return headers.get("cf-connecting-ip") ?? undefined
}

/** The caller as Cloudflare sees it. Locally there is no such header and everyone shares one bucket. */
export function clientId(headers: Headers): string {
  return headers.get("cf-connecting-ip") ?? "local"
}

/** Tests and load scripts may skip the limits with the secret in RATE_LIMIT_BYPASS_TOKEN (never set in production). */
export function bypassesLimits(env: AppEnv["Bindings"], headers: Headers): boolean {
  const token = env.RATE_LIMIT_BYPASS_TOKEN
  return !!token && headers.get("x-rate-limit-bypass") === token
}

/** Throws a 429 (with Retry-After) when `limit` is exceeded. */
export async function enforce(env: AppEnv["Bindings"], headers: Headers, limit: Limit): Promise<void> {
  if (bypassesLimits(env, headers)) return
  const result = await hit(createDb(env.DB), limit)
  if (!result.allowed) throw new RateLimitedError(result.retryAfter)
}

/** Limits a route per client: `name` is the bucket prefix, for example "validate". */
export function rateLimit(name: string, limit: { max: number; windowSeconds: number }): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await enforce(c.env, c.req.raw.headers, { bucket: `${name}:ip:${clientId(c.req.raw.headers)}`, ...limit })
    return next()
  }
}
