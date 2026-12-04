import type { TrackingEvent } from "../../../../database/schema"
import type { TrackingConfig } from "../../../admin/settings/store"
import type { Fetcher, ServerEvent } from "./types"

const GA4_COLLECT = "https://www.google-analytics.com/mp/collect"

/**
 * Only the purchase goes through the Measurement Protocol: the browser already sends the other events with gtag, and
 * GA4 can only drop a duplicate of a purchase (by `transaction_id`). A second copy of a view or a cart add would double the counts.
 */
export function ga4Active(tracking: TrackingConfig, apiSecret: string | undefined, event: TrackingEvent): boolean {
  return event === "Purchase" && /^G-[A-Za-z0-9]{4,30}$/.test(tracking.googleAnalyticsId.trim()) && Boolean(apiSecret?.trim()) && tracking.events.Purchase
}

export function buildGa4Payload(event: ServerEvent): Record<string, unknown> {
  return {
    client_id: event.context.gaClientId ?? event.visitorId ?? event.eventId,
    events: [
      {
        name: "purchase",
        params: {
          currency: event.currency,
          value: event.value ?? 0,
          transaction_id: event.orderId ?? event.eventId,
          items: event.items.map((item) => ({ item_id: item.id, item_name: item.name, item_variant: item.variant, price: item.price, quantity: item.quantity })),
        },
      },
    ],
  }
}

/** Sends the purchase to GA4. Never throws. */
export async function sendGa4Event(input: { tracking: TrackingConfig; apiSecret: string | undefined; event: ServerEvent; fetcher?: Fetcher }): Promise<boolean> {
  const { tracking, apiSecret, event } = input
  if (!ga4Active(tracking, apiSecret, event.name) || !apiSecret) return false
  try {
    const url = `${GA4_COLLECT}?measurement_id=${encodeURIComponent(tracking.googleAnalyticsId.trim())}&api_secret=${encodeURIComponent(apiSecret.trim())}`
    const res = await (input.fetcher ?? fetch)(url, { method: "POST", body: JSON.stringify(buildGa4Payload(event)) })
    return res.ok
  } catch {
    return false
  }
}
