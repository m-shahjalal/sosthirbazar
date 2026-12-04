import { eq, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import {
  products,
  storefrontEvents,
  storefrontSessions,
  type StorefrontEventType,
  type TrafficSource,
} from "../../../database/schema"

const DAY_MS = 86_400_000
/** Raw analytics rows are kept this long (the overview reads at most 2 x 90 days; older data is dropped by the cron). */
export const ANALYTICS_RETENTION_DAYS = 90

/** Deletes events, then sessions, older than the retention window. Returns nothing; run from the scheduled handler. */
export async function pruneStorefrontAnalytics(db: Db, nowMs: number = Date.now()): Promise<void> {
  const cutoff = new Date(nowMs - ANALYTICS_RETENTION_DAYS * DAY_MS).toISOString()
  await db.run(sql`delete from storefront_events where created_at < ${cutoff}`)
  await db.run(sql`delete from storefront_sessions where started_at < ${cutoff}`)
}
export interface AnalyticsEventInput {
  sessionId: string
  visitorId: string
  eventType: StorefrontEventType
  source?: TrafficSource
  /** The id the browser also sent to the ad platforms. A second event with the same id is ignored. */
  eventId?: string | undefined
  productId?: string | undefined
  path?: string
}

/**
 * Records a first-party storefront event and updates the browsing session's last-seen timestamp. Returns false when
 * the event id was already recorded (a retry), so the caller does not forward it twice.
 * Unknown product IDs are ignored (recorded as null) so stale client links never fail tracking.
 */
export async function recordStorefrontEvent(db: Db, input: AnalyticsEventInput, at: Date = new Date()): Promise<boolean> {
  const now = at.toISOString()
  let resolvedProductId: string | null = null
  if (input.productId) {
    const found = await db.select({ id: products.id }).from(products).where(eq(products.id, input.productId)).get()
    resolvedProductId = found?.id ?? null
  }
  const rawPath = (input.path ?? "/").trim().slice(0, 300) || "/"
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`

  const [, inserted] = await db.batch([
    db
      .insert(storefrontSessions)
      .values({
        id: input.sessionId,
        visitorId: input.visitorId,
        source: input.source ?? "direct",
        startedAt: now,
        lastSeenAt: now,
      })
      .onConflictDoUpdate({
        target: storefrontSessions.id,
        set: { lastSeenAt: now },
      }),
    db
      .insert(storefrontEvents)
      .values({
        id: crypto.randomUUID(),
        sessionId: input.sessionId,
        eventId: input.eventId ?? null,
        eventType: input.eventType,
        productId: resolvedProductId,
        path,
        createdAt: now,
      })
      .onConflictDoNothing({ target: storefrontEvents.eventId })
      .returning({ id: storefrontEvents.id }),
  ])
  return inserted.length > 0
}

