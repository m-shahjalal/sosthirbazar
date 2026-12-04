import { eq } from "drizzle-orm"

import type { Db } from "../../../../database/client"
import { orders } from "../../../../database/schema"
import { recordStorefrontEvent } from "../../../admin/storefront/analytics"
import { readTracking } from "../../../admin/settings/store"
import type { Bindings } from "../../../../lib/types"
import { isBot } from "./bots"
import { dispatchServerEvent } from "./dispatch"
import { FIRST_PARTY_EVENT, type TrackingEventInput } from "./schema"
import type { ServerEvent } from "./types"

export interface HandledEvent {
  /** False when the event id was already recorded in first-party analytics. */
  recorded: boolean
  /** Work to finish after the response (reading settings and calling the ad platforms). */
  forward: Promise<void> | null
}

/**
 * The one entry point for storefront events from the browser.
 *
 * 1. The first-party record is always written: it is anonymous, never leaves our database and needs no consent.
 * 2. Third-party servers (Meta CAPI, TikTok Events API) only hear about it with consent, and only for an event whose
 *    switch is on. A repeated event id is forwarded again on purpose: a visitor who agrees to cookies after the page
 *    view was recorded sends that view again with consent, and Meta and TikTok drop the duplicate by event id.
 * 3. A purchase is recorded here but never forwarded: the order itself sends it (see `trackPlacedOrder`) with the
 *    server's own total, under the same event id (the order number), which is also what the browser pixel uses.
 */
export async function handleTrackingEvent(input: { env: Bindings; db: Db; event: TrackingEventInput; clientIp: string | undefined; userAgent: string | undefined; requestId?: string | undefined }): Promise<HandledEvent> {
  const { env, db, event, clientIp } = input
  // Crawlers and headless browsers are not customers: they are neither counted nor sent to the ad platforms.
  if (isBot(input.userAgent ?? event.context.userAgent)) return { recorded: false, forward: null }
  if (event.event === "Purchase") {
    // Only a real order counts as a purchase.
    const order = await db.select({ id: orders.id }).from(orders).where(eq(orders.orderNumber, event.eventId)).get()
    if (!order) return { recorded: false, forward: null }
  }

  const firstParty = FIRST_PARTY_EVENT[event.event]
  const recorded = firstParty
    ? await recordStorefrontEvent(db, {
    sessionId: event.sessionId,
    visitorId: event.visitorId,
    eventType: firstParty,
    source: event.source,
    eventId: event.eventId,
    productId: event.items[0]?.id,
    path: event.path,
  })
    : false
  if (event.event === "Purchase") return { recorded, forward: null }

  const serverEvent: ServerEvent = {
    name: event.event,
    eventId: event.eventId,
    currency: event.currency,
    items: event.items,
    ...(event.value !== undefined ? { value: event.value } : {}),
    context: event.context,
    clientIp,
    userAgent: event.context.userAgent ?? input.userAgent,
    visitorId: event.visitorId,
    // The visitor id is a stable anonymous id: it lets Meta and TikTok join the event to the browser's own.
    ...(event.searchString ? { searchString: event.searchString } : {}),
    identity: { externalId: event.visitorId, ...event.user },
  }
  const forward = (async () => {
    const tracking = await readTracking(db)
    await dispatchServerEvent({ env, tracking, consent: event.context.consent, event: serverEvent, requestId: input.requestId })
  })().catch(() => {})
  return { recorded, forward }
}
