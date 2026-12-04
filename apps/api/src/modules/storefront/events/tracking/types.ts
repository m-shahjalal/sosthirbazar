import type { TrackingEvent } from "../../../../database/schema"
import type { TrackingContext, TrackItem } from "./schema"
import type { RawIdentity } from "./user-data"

/** One conversion event as the server sends it to Meta, TikTok and GA4. */
export interface ServerEvent {
  name: TrackingEvent
  /** The browser pixel call carries the same id so the platforms count the event once. The order number for a purchase. */
  eventId: string
  /** Unix seconds. */
  time?: number
  value?: number
  currency: string
  items: TrackItem[]
  orderId?: string
  /** Search only. */
  searchString?: string
  context: Pick<TrackingContext, "pageUrl" | "referrer" | "fbp" | "fbc" | "ttp" | "ttclid" | "gaClientId">
  /** Only a real client address. Never a placeholder. */
  clientIp?: string | undefined
  userAgent?: string | undefined
  identity?: RawIdentity
  /** Fallback GA4 client id when the visitor has no `_ga` cookie. */
  visitorId?: string
}

export type Fetcher = typeof fetch
