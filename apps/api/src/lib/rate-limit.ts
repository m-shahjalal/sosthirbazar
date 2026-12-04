import { sql } from "drizzle-orm"

import type { Db } from "../database/client"
import { rateLimitCounters } from "../database/schema"

export interface Limit {
  /** What is limited, for example "order:ip:1.2.3.4". */
  bucket: string
  max: number
  windowSeconds: number
}

export interface LimitResult {
  allowed: boolean
  /** Seconds until the window resets (at least 1). */
  retryAfter: number
}

/** The accepted defaults (spec 004): ordering 5 per 10 minutes per client and 5 per hour per phone, validate 30 and lookup 20 per minute. */
export const limits = {
  orderClient: { max: 5, windowSeconds: 600 },
  orderPhone: { max: 5, windowSeconds: 3600 },
  validate: { max: 30, windowSeconds: 60 },
  lookup: { max: 20, windowSeconds: 60 },
  /** Spec 005: SMS codes per phone and per client, and verify tries per client. Per code attempts and lockout are in lib/customer-auth.ts. */
  otpSendPhone: { max: 3, windowSeconds: 600 },
  otpSendClient: { max: 10, windowSeconds: 3600 },
  otpVerifyClient: { max: 30, windowSeconds: 600 },
  /** Storefront events: a page view and a few shopping events per navigation. Generous, because mobile carriers share one address between many people. */
  events: { max: 300, windowSeconds: 60 },
} as const

/** Start of the fixed window an instant falls in (epoch aligned, so every isolate agrees). */
export function windowStart(nowMs: number, windowSeconds: number): number {
  const size = windowSeconds * 1000
  return Math.floor(nowMs / size) * size
}

/**
 * Counts one request in the bucket's current fixed window and says whether it is within the limit. One upsert,
 * so concurrent requests add up. Requests over the limit are counted too, which only matters inside the same window.
 */
export async function hit(db: Db, limit: Limit, nowMs: number = Date.now()): Promise<LimitResult> {
  const start = windowStart(nowMs, limit.windowSeconds)
  const row = await db
    .insert(rateLimitCounters)
    .values({ bucket: limit.bucket, windowStart: new Date(start).toISOString(), count: 1 })
    .onConflictDoUpdate({ target: [rateLimitCounters.bucket, rateLimitCounters.windowStart], set: { count: sql`${rateLimitCounters.count} + 1` } })
    .returning({ count: rateLimitCounters.count })
    .get()
  return {
    allowed: (row?.count ?? 1) <= limit.max,
    retryAfter: Math.max(1, Math.ceil((start + limit.windowSeconds * 1000 - nowMs) / 1000)),
  }
}

/** Counters of windows that ended more than a day ago are useless. */
export function purgeCounters(db: Db, nowMs: number = Date.now()) {
  return db.delete(rateLimitCounters).where(sql`${rateLimitCounters.windowStart} < ${new Date(nowMs - 86_400_000).toISOString()}`)
}
