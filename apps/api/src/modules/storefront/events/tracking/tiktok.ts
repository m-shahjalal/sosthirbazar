import type { TrackingEvent } from "../../../../database/schema"
import type { TrackingConfig } from "../../../admin/settings/store"
import type { Fetcher, ServerEvent } from "./types"
import { hashIdentity } from "./user-data"

const TIKTOK_EVENT_API = "https://business-api.tiktok.com/open_api/v1.3/event/track/"

/** Names as the TikTok Events API (and the browser `ttq.track`) knows them. */
export const TIKTOK_EVENT: Record<Exclude<TrackingEvent, "PageView">, string> = {
  ViewContent: "ViewContent",
  AddToCart: "AddToCart",
  InitiateCheckout: "InitiateCheckout",
  Purchase: "CompletePayment",
  Search: "Search",
  AddPaymentInfo: "AddPaymentInfo",
  AddToWishlist: "AddToWishlist",
  CompleteRegistration: "CompleteRegistration",
}

export function tiktokActive(tracking: TrackingConfig, accessToken: string | undefined, event: TrackingEvent): boolean {
  return event !== "PageView" && Boolean(tracking.tiktokPixelId.trim()) && Boolean(accessToken?.trim()) && tracking.events[event]
}

export async function buildTiktokPayload(pixelCode: string, event: ServerEvent): Promise<Record<string, unknown> | null> {
  if (event.name === "PageView") return null
  const identity = await hashIdentity(event.identity ?? {})
  const user: Record<string, unknown> = {}
  if (identity.phone) user.phone_number = identity.phone
  if (identity.externalId) user.external_id = identity.externalId
  if (event.clientIp) user.ip = event.clientIp
  if (event.userAgent) user.user_agent = event.userAgent
  if (event.context.ttp) user.ttp = event.context.ttp
  if (event.context.ttclid) user.ttclid = event.context.ttclid

  return {
    event_source: "web",
    event_source_id: pixelCode,
    data: [
      {
        event: TIKTOK_EVENT[event.name],
        event_time: event.time ?? Math.floor(Date.now() / 1000),
        event_id: event.eventId,
        user,
        page: { ...(event.context.pageUrl ? { url: event.context.pageUrl } : {}), ...(event.context.referrer ? { referrer: event.context.referrer } : {}) },
        properties: {
          currency: event.currency,
          ...(event.value !== undefined ? { value: event.value } : {}),
          content_type: "product",
          contents: event.items.map((item) => ({ content_id: item.id, content_name: item.name, quantity: item.quantity, price: item.price })),
          ...(event.orderId ? { order_id: event.orderId } : {}),
        },
      },
    ],
  }
}

/** Sends one event to the TikTok Events API. Never throws. */
export async function sendTiktokEvent(input: { tracking: TrackingConfig; accessToken: string | undefined; event: ServerEvent; fetcher?: Fetcher }): Promise<boolean> {
  const { tracking, accessToken, event } = input
  if (!tiktokActive(tracking, accessToken, event.name) || !accessToken) return false
  try {
    const body = await buildTiktokPayload(tracking.tiktokPixelId.trim(), event)
    if (!body) return false
    const res = await (input.fetcher ?? fetch)(TIKTOK_EVENT_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Access-Token": accessToken.trim() },
      body: JSON.stringify(body),
    })
    return res.ok
  } catch {
    return false
  }
}
