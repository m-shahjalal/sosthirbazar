import type { TrackingEvent } from "../../../../database/schema"
import type { TrackingConfig } from "../../../admin/settings/store"
import type { Fetcher, ServerEvent } from "./types"
import { hashIdentity, sha256Hex } from "./user-data"

/** Graph API version of the Conversions API endpoint. Meta supports each version for about two years: bump it when a newer one ships. */
export const META_GRAPH_VERSION = "v26.0"

/** Attempts per event (the first plus retries on a network error, HTTP 429 or 5xx), and the first back-off in ms (doubles each time). */
const MAX_ATTEMPTS = 3
const BASE_DELAY_MS = 250

/** The address of a local machine says nothing about the customer: it is left out, never sent as a placeholder. */
function isLoopbackIp(ip: string): boolean {
  return ip === "::1" || ip.startsWith("127.")
}

export type Sleep = (ms: number) => Promise<void>
const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Local development without a token: the Graph call is logged instead of sent (see `devMockFetcher`). */
export function isDevelopment(env: { ENVIRONMENT?: string | undefined }): boolean {
  return (env.ENVIRONMENT ?? "development") === "development"
}

/**
 * A stand-in for Meta in development. It logs the exact body that would be sent and answers like Graph does, so the
 * whole path (consent, dedup id, hashing, retries) runs without a token. With a real `META_ACCESS_TOKEN` in
 * `.dev.vars` the real Graph API is called instead, so Events Manager "Test events" works locally.
 */
export const devMockFetcher: Fetcher = async (url, init) => {
  const body = typeof init?.body === "string" ? init.body : ""
  console.info(`[meta-capi:dev-mock] POST ${String(url).replace(/access_token=[^&]*/, "access_token=***")} ${body}`)
  return new Response(JSON.stringify({ events_received: 1, fbtrace_id: "dev-mock" }), { status: 200, headers: { "Content-Type": "application/json" } })
}

export function metaActive(tracking: TrackingConfig, accessToken: string | undefined, event: TrackingEvent): boolean {
  return tracking.metaEnabled && /^\d{5,20}$/.test(tracking.metaPixelId.trim()) && Boolean(accessToken?.trim()) && tracking.events[event]
}

/** The Conversions API body for one event. Pure, so the hashing and the field names can be tested without a network. */
export async function buildMetaPayload(event: ServerEvent, testEventCode?: string): Promise<Record<string, unknown>> {
  const identity = await hashIdentity(event.identity ?? {})
  const userData: Record<string, unknown> = {}
  if (identity.phone) userData.ph = [identity.phone]
  if (identity.email) userData.em = [identity.email]
  if (identity.firstName) userData.fn = [identity.firstName]
  if (identity.lastName) userData.ln = [identity.lastName]
  if (identity.externalId) userData.external_id = [identity.externalId]
  userData.country = [await sha256Hex("bd")]
  if (event.clientIp && !isLoopbackIp(event.clientIp)) userData.client_ip_address = event.clientIp
  if (event.userAgent) userData.client_user_agent = event.userAgent
  if (event.context.fbp) userData.fbp = event.context.fbp
  if (event.context.fbc) userData.fbc = event.context.fbc

  const customData: Record<string, unknown> = {}
  if (event.name !== "PageView") {
    customData.currency = event.currency
    if (event.value !== undefined) customData.value = event.value
    if (event.orderId) customData.order_id = event.orderId
    if (event.searchString) customData.search_string = event.searchString
    if (event.name === "CompleteRegistration") customData.status = true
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

/** Retries a network error, 429 and 5xx with exponential back-off. A 4xx is a request Meta will never accept, so it is not repeated. */
export async function postWithRetry(pixelId: string, accessToken: string, body: unknown, fetcher: Fetcher, sleep: Sleep = realSleep): Promise<Response> {
  let lastError: unknown
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await post(pixelId, accessToken, body, fetcher)
      if (res.ok || (res.status < 500 && res.status !== 429) || attempt === MAX_ATTEMPTS) return res
    } catch (error) {
      lastError = error
      if (attempt === MAX_ATTEMPTS) throw error
    }
    await sleep(BASE_DELAY_MS * 2 ** (attempt - 1))
  }
  throw lastError
}

/** Sends one event to Meta Conversions API. Never throws: tracking must not break the shop. */
export async function sendMetaEvent(input: {
  tracking: TrackingConfig
  accessToken: string | undefined
  event: ServerEvent
  fetcher?: Fetcher
  sleep?: Sleep
  requestId?: string | undefined
}): Promise<boolean> {
  const { tracking, accessToken, event } = input
  if (!metaActive(tracking, accessToken, event.name) || !accessToken) return false
  const log = { requestId: input.requestId, event: event.name, eventId: event.eventId }
  try {
    const res = await postWithRetry(tracking.metaPixelId.trim(), accessToken.trim(), await buildMetaPayload(event, tracking.metaTestEventCode), input.fetcher ?? fetch, input.sleep)
    if (!res.ok) console.warn("[meta-capi] rejected", JSON.stringify({ ...log, status: res.status, body: (await res.text().catch(() => "")).slice(0, 500) }))
    return res.ok
  } catch (error) {
    console.warn("[meta-capi] failed", JSON.stringify({ ...log, error: error instanceof Error ? error.message : String(error) }))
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
  /** True in development without a token: the call was logged, not sent. */
  mocked: boolean
}

/** One diagnostic event from the admin page, with Meta's answer (`events_received`, `fbtrace_id` or the error message). */
export async function sendMetaTestEvent(input: {
  pixelId: string
  accessToken: string | undefined
  /** Development without a token: log the Graph call instead of sending it. */
  mock?: boolean
  eventName: TrackingEvent
  testEventCode?: string | undefined
  eventSourceUrl?: string | undefined
  clientIp?: string | undefined
  userAgent?: string | undefined
  fetcher?: Fetcher
  sleep?: Sleep
}): Promise<MetaTestResult> {
  const eventId = `test_${crypto.randomUUID()}`
  const pixelId = input.pixelId.trim()
  const testEventCode = input.testEventCode?.trim() || null
  const accessToken = input.mock ? "dev-mock" : input.accessToken?.trim()
  const mocked = Boolean(input.mock)
  const fail = (error: string, fbtraceId: string | null = null): MetaTestResult => ({ ok: false, eventId, eventName: input.eventName, testEventCode, eventsReceived: 0, fbtraceId, error, mocked })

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
    const res = await postWithRetry(pixelId, accessToken, payload, input.mock ? devMockFetcher : (input.fetcher ?? fetch), input.sleep)
    const json = (await res.json().catch(() => null)) as { events_received?: number; fbtrace_id?: string; error?: { message?: string } } | null
    if (!res.ok) return fail(json?.error?.message ?? `Meta Graph API returned HTTP ${res.status}`, json?.fbtrace_id ?? null)
    return { ok: true, eventId, eventName: input.eventName, testEventCode, eventsReceived: Number(json?.events_received ?? 1), fbtraceId: json?.fbtrace_id ?? null, error: null, mocked }
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to reach Meta Graph API")
  }
}
