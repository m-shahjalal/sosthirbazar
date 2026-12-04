import type { TrackingEvent } from "../../../../database/schema"
import type { TrackingConfig } from "../../../admin/settings/store"
import type { Fetcher, ServerEvent } from "./types"
import { hashIdentity, sha256Hex } from "./user-data"

const META_GRAPH_VERSION = "v21.0"

export function metaActive(tracking: TrackingConfig, accessToken: string | undefined, event: TrackingEvent): boolean {
  return tracking.metaEnabled && /^\d{5,20}$/.test(tracking.metaPixelId.trim()) && Boolean(accessToken?.trim()) && tracking.events[event]
}

/** The Conversions API body for one event. Pure, so the hashing and the field names can be tested without a network. */
export async function buildMetaPayload(event: ServerEvent, testEventCode?: string): Promise<Record<string, unknown>> {
  const identity = await hashIdentity(event.identity ?? {})
  const userData: Record<string, unknown> = {}
  if (identity.phone) userData.ph = [identity.phone]
  if (identity.firstName) userData.fn = [identity.firstName]
  if (identity.lastName) userData.ln = [identity.lastName]
  if (identity.externalId) userData.external_id = [identity.externalId]
  userData.country = [await sha256Hex("bd")]
  if (event.clientIp) userData.client_ip_address = event.clientIp
  if (event.userAgent) userData.client_user_agent = event.userAgent
  if (event.context.fbp) userData.fbp = event.context.fbp
  if (event.context.fbc) userData.fbc = event.context.fbc

  const customData: Record<string, unknown> = {}
  if (event.name !== "PageView") {
    customData.currency = event.currency
    if (event.value !== undefined) customData.value = event.value
    if (event.orderId) customData.order_id = event.orderId
    if (event.items.length > 0) {
      customData.content_type = "product"
      customData.content_ids = [...new Set(event.items.map((item) => item.id))]
      customData.contents = event.items.map((item) => ({ id: item.id, quantity: item.quantity, item_price: item.price }))
      customData.num_items = event.items.reduce((sum, item) => sum + item.quantity, 0)
    }
  }

  return {
    data: [
      {
        event_name: event.name,
        event_time: event.time ?? Math.floor(Date.now() / 1000),
        event_id: event.eventId,
        action_source: "website",
        ...(event.context.pageUrl ? { event_source_url: event.context.pageUrl } : {}),
        user_data: userData,
        ...(Object.keys(customData).length > 0 ? { custom_data: customData } : {}),
      },
    ],
    ...(testEventCode?.trim() ? { test_event_code: testEventCode.trim() } : {}),
  }
}

async function post(pixelId: string, accessToken: string, body: unknown, fetcher: Fetcher): Promise<Response> {
  return fetcher(`https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

/** Sends one event to Meta Conversions API. Never throws: tracking must not break the shop. */
export async function sendMetaEvent(input: {
  tracking: TrackingConfig
  accessToken: string | undefined
  event: ServerEvent
  fetcher?: Fetcher
}): Promise<boolean> {
  const { tracking, accessToken, event } = input
  if (!metaActive(tracking, accessToken, event.name) || !accessToken) return false
  try {
    const res = await post(tracking.metaPixelId.trim(), accessToken.trim(), await buildMetaPayload(event, tracking.metaTestEventCode), input.fetcher ?? fetch)
    return res.ok
  } catch {
    return false
  }
}

export interface MetaTestResult {
  ok: boolean
  eventId: string
  eventName: TrackingEvent
  testEventCode: string | null
  eventsReceived: number
  fbtraceId: string | null
  error: string | null
}

/** One diagnostic event from the admin page, with Meta's answer (`events_received`, `fbtrace_id` or the error message). */
export async function sendMetaTestEvent(input: {
  pixelId: string
  accessToken: string | undefined
  eventName: TrackingEvent
  testEventCode?: string | undefined
  eventSourceUrl?: string | undefined
  clientIp?: string | undefined
  userAgent?: string | undefined
  fetcher?: Fetcher
}): Promise<MetaTestResult> {
  const eventId = `test_${crypto.randomUUID()}`
  const pixelId = input.pixelId.trim()
  const testEventCode = input.testEventCode?.trim() || null
  const accessToken = input.accessToken?.trim()
  const fail = (error: string, fbtraceId: string | null = null): MetaTestResult => ({ ok: false, eventId, eventName: input.eventName, testEventCode, eventsReceived: 0, fbtraceId, error })

  if (!/^\d{5,20}$/.test(pixelId)) return fail("Invalid or missing Meta Pixel ID")
  if (!accessToken) return fail("META_ACCESS_TOKEN secret is not configured on the API server")

  const payload = await buildMetaPayload(
    {
      name: input.eventName,
      eventId,
      currency: "BDT",
      value: 100,
      items: [{ id: "test-product", price: 100, quantity: 1 }],
      ...(input.eventName === "Purchase" ? { orderId: eventId } : {}),
      context: { ...(input.eventSourceUrl ? { pageUrl: input.eventSourceUrl } : {}) },
      clientIp: input.clientIp,
      userAgent: input.userAgent,
      identity: { externalId: "bagdad-admin-test" },
    },
    testEventCode ?? undefined,
  )
  try {
    const res = await post(pixelId, accessToken, payload, input.fetcher ?? fetch)
    const json = (await res.json().catch(() => null)) as { events_received?: number; fbtrace_id?: string; error?: { message?: string } } | null
    if (!res.ok) return fail(json?.error?.message ?? `Meta Graph API returned HTTP ${res.status}`, json?.fbtrace_id ?? null)
    return { ok: true, eventId, eventName: input.eventName, testEventCode, eventsReceived: Number(json?.events_received ?? 1), fbtraceId: json?.fbtrace_id ?? null, error: null }
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to reach Meta Graph API")
  }
}
