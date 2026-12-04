import { z } from "@hono/zod-openapi"

import { storefrontEventTypes, trackingEvents, trafficSources, type StorefrontEventType, type TrackingEvent } from "../../../../database/schema"

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/

/** A cookie value that is not in the expected shape is dropped, never a reason to refuse the event. */
const cookieValue = (pattern: RegExp) => z.string().max(200).regex(pattern).optional().catch(undefined)

/**
 * What the browser knows about the visitor and the page. First-party cookies (`_fbp`, `_fbc`, `_ttp`, `_ga`) cannot
 * reach the API on their own because the API is another origin, so the browser reads and sends them.
 */
export const trackingContextSchema = z.object({
  /** The full URL of the page the event happened on. */
  pageUrl: z.string().url().max(2000).optional().catch(undefined),
  referrer: z.string().max(2000).optional().catch(undefined),
  userAgent: z.string().max(500).optional().catch(undefined),
  fbp: cookieValue(/^fb\.\d\.\d+\.\d+$/),
  fbc: cookieValue(/^fb\.\d\.\d+\.[A-Za-z0-9_-]+$/),
  ttp: cookieValue(/^[A-Za-z0-9._-]+$/),
  ttclid: cookieValue(/^[A-Za-z0-9._-]+$/),
  /** The GA4 client id taken from the `_ga` cookie (`123.456`). */
  gaClientId: cookieValue(/^\d{1,12}\.\d{1,12}$/),
  /** Whether the visitor allows third-party trackers. The server also checks the store's "require consent" setting. */
  consent: z.boolean().default(false),
})
export type TrackingContext = z.infer<typeof trackingContextSchema>

export const trackItemSchema = z.object({
  /** The product id. */
  id: z.string().min(1).max(64),
  name: z.string().max(200).optional(),
  variant: z.string().max(200).optional(),
  price: z.number().min(0).max(100_000_000),
  quantity: z.number().int().min(1).max(1000).default(1),
})
export type TrackItem = z.infer<typeof trackItemSchema>

export const trackingEventInput = z.object({
  event: z.enum(trackingEvents),
  /** Generated once per event in the browser and reused for the pixel call, so Meta and TikTok drop the duplicate. */
  eventId: z.string().regex(ID_PATTERN),
  sessionId: z.string().regex(ID_PATTERN),
  visitorId: z.string().regex(ID_PATTERN),
  source: z.enum(trafficSources).default("direct"),
  path: z.string().trim().max(300).default("/"),
  items: z.array(trackItemSchema).max(100).default([]),
  value: z.number().min(0).max(1_000_000_000).optional(),
  currency: z.literal("BDT").default("BDT"),
  /** Purchase only: the order number the server already knows. */
  orderId: z.string().max(40).optional(),
  /** Search only: what the visitor typed. */
  searchString: z.string().trim().max(200).optional(),
  /** What the visitor told us about themselves (checkout, sign-in). Hashed before it leaves the server. */
  user: z.object({ phone: z.string().max(40).optional(), email: z.string().max(200).optional(), name: z.string().max(200).optional() }).optional(),
  context: trackingContextSchema.default({ consent: false }),
})
export type TrackingEventInput = z.infer<typeof trackingEventInput>

/** The first-party analytics name of each storefront event. Events without one (search, payment step, wishlist, registration) go to the ad platforms only. */
export const FIRST_PARTY_EVENT: Partial<Record<TrackingEvent, StorefrontEventType>> = {
  PageView: "page_view",
  ViewContent: "product_view",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
}
export { storefrontEventTypes }
