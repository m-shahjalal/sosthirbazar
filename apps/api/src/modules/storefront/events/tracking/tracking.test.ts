import { beforeEach, describe, expect, it, vi } from "vitest"

import { createTestEnv } from "../../../../test-support/d1"
import type { TrackingConfig } from "../../../admin/settings/store"
import { consentAllows, dispatchServerEvent } from "./dispatch"
import { handleTrackingEvent } from "./events"
import { buildGa4Payload, ga4Active } from "./ga4"
import { buildMetaPayload, sendMetaEvent, sendMetaTestEvent } from "./meta"
import { trackingEventInput } from "./schema"
import { buildTiktokPayload } from "./tiktok"
import type { ServerEvent } from "./types"
import { trackPlacedOrder } from "./purchase"
import { phoneForHashing, sha256Hex } from "./user-data"

const tracking: TrackingConfig = {
  metaPixelId: "123456789012345",
  metaTestEventCode: "TEST99",
  metaEnabled: true,
  googleAnalyticsId: "G-ABCD1234",
  gtmContainerId: "",
  tiktokPixelId: "CABCDEF123456",
  requireConsent: true,
  events: { PageView: true, ViewContent: true, AddToCart: true, InitiateCheckout: true, Purchase: true, Search: true, AddPaymentInfo: true, AddToWishlist: true, CompleteRegistration: true },
}
const secrets = { META_ACCESS_TOKEN: "meta", TIKTOK_ACCESS_TOKEN: "tt", GA4_API_SECRET: "ga" }

const purchase: ServerEvent = {
  name: "Purchase",
  eventId: "BG-261204-ABCDEF",
  orderId: "BG-261204-ABCDEF",
  currency: "BDT",
  value: 1250,
  items: [{ id: "p1", price: 625, quantity: 2 }],
  context: { pageUrl: "https://shop.example/checkout", fbp: "fb.1.1700000000000.123", ttp: "ttp-1", gaClientId: "111.222" },
  clientIp: "203.0.113.9",
  userAgent: "UA",
  identity: { phone: "০১৭১২৩৪৫৬৭৮", name: "Rahim Uddin", externalId: "cust-1" },
}

interface MetaEvent {
  event_id: string
  event_source_url?: string
  user_data: Record<string, unknown>
  custom_data: Record<string, unknown>
}
interface TiktokEvent {
  event: string
  event_id: string
  user: Record<string, unknown>
  properties: { contents: Record<string, unknown>[] }
}

describe("phone normalisation for ad platforms", () => {
  it("gives E.164 digits without + for every local spelling, Bangla digits included", () => {
    for (const raw of ["01712345678", "+8801712345678", "8801712345678", "০১৭১২৩৪৫৬৭৮", "017-1234 5678"]) {
      expect(phoneForHashing(raw)).toBe("8801712345678")
    }
    expect(phoneForHashing("12345")).toBeNull()
    expect(phoneForHashing(undefined)).toBeNull()
  })
})

describe("Meta payload", () => {
  it("hashes the normalised phone, name and external id, and sends the dedup id and page", async () => {
    const body = (await buildMetaPayload(purchase, "TEST99")) as { data: MetaEvent[]; test_event_code: string }
    const [event] = body.data
    expect(event?.event_id).toBe("BG-261204-ABCDEF")
    expect(event?.event_source_url).toBe("https://shop.example/checkout")
    expect(event?.user_data.ph).toEqual([await sha256Hex("8801712345678")])
    expect(event?.user_data.fn).toEqual([await sha256Hex("rahim")])
    expect(event?.user_data.ln).toEqual([await sha256Hex("uddin")])
    expect(event?.user_data.external_id).toEqual([await sha256Hex("cust-1")])
    expect(event?.user_data.fbp).toBe("fb.1.1700000000000.123")
    expect(event?.user_data.client_ip_address).toBe("203.0.113.9")
    expect(event?.custom_data).toMatchObject({ currency: "BDT", value: 1250, order_id: "BG-261204-ABCDEF", content_ids: ["p1"], num_items: 2 })
    expect(body.test_event_code).toBe("TEST99")
  })

  it("never sends a placeholder client address", async () => {
    const body = (await buildMetaPayload({ ...purchase, clientIp: undefined })) as { data: { user_data: Record<string, unknown> }[] }
    expect(body.data[0]?.user_data).not.toHaveProperty("client_ip_address")
  })

  it("sends no custom_data for a page view", async () => {
    const body = (await buildMetaPayload({ ...purchase, name: "PageView" })) as { data: Record<string, unknown>[] }
    expect(body.data[0]).not.toHaveProperty("custom_data")
  })

  it("skips when Meta is off, the token is missing or the event switch is off", async () => {
    const fetcher = vi.fn()
    const base = { event: purchase, fetcher }
    expect(await sendMetaEvent({ ...base, tracking: { ...tracking, metaEnabled: false }, accessToken: "t" })).toBe(false)
    expect(await sendMetaEvent({ ...base, tracking, accessToken: undefined })).toBe(false)
    expect(await sendMetaEvent({ ...base, tracking: { ...tracking, events: { ...tracking.events, Purchase: false } }, accessToken: "t" })).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("posts to the Graph API for the pixel", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }))
    expect(await sendMetaEvent({ tracking, accessToken: "tok", event: purchase, fetcher })).toBe(true)
    const [url] = fetcher.mock.calls[0] as unknown as [string]
    expect(url).toContain("/123456789012345/events?access_token=tok")
  })

  it("reports Meta's answer for the admin test event", async () => {
    const ok = await sendMetaTestEvent({ pixelId: "123456789012345", accessToken: "t", eventName: "PageView", fetcher: async () => new Response(JSON.stringify({ events_received: 1, fbtrace_id: "tr" })) })
    expect(ok).toMatchObject({ ok: true, eventsReceived: 1, fbtraceId: "tr" })
    const bad = await sendMetaTestEvent({ pixelId: "abc", accessToken: "t", eventName: "PageView" })
    expect(bad.ok).toBe(false)
  })
})

describe("TikTok and GA4 payloads", () => {
  it("maps Purchase to CompletePayment with hashed identity, ttp and the same event id", async () => {
    const body = (await buildTiktokPayload("CABCDEF123456", purchase)) as { data: TiktokEvent[] }
    const [event] = body.data
    expect(event?.event).toBe("CompletePayment")
    expect(event?.event_id).toBe("BG-261204-ABCDEF")
    expect(event?.user.phone_number).toBe(await sha256Hex("8801712345678"))
    expect(event?.user.ttp).toBe("ttp-1")
    expect(event?.properties.contents[0]).toMatchObject({ content_id: "p1", quantity: 2, price: 625 })
  })

  it("has no TikTok event for a page view", async () => {
    expect(await buildTiktokPayload("C1", { ...purchase, name: "PageView" })).toBeNull()
  })

  it("sends only purchases to GA4, with the order number as transaction_id and the _ga client id", () => {
    expect(ga4Active(tracking, "s", "Purchase")).toBe(true)
    expect(ga4Active(tracking, "s", "AddToCart")).toBe(false)
    expect(ga4Active(tracking, undefined, "Purchase")).toBe(false)
    const body = buildGa4Payload(purchase) as { client_id: string; events: { name: string; params: Record<string, unknown> }[] }
    expect(body.client_id).toBe("111.222")
    expect(body.events[0]).toMatchObject({ name: "purchase", params: { transaction_id: "BG-261204-ABCDEF", value: 1250 } })
  })
})

describe("consent gating", () => {
  it("allows trackers only with consent while the store requires it", () => {
    expect(consentAllows({ requireConsent: true }, false)).toBe(false)
    expect(consentAllows({ requireConsent: true }, true)).toBe(true)
    expect(consentAllows({ requireConsent: false }, false)).toBe(true)
  })

  it("sends nothing without consent and everything that is set up with it", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }))
    expect(await dispatchServerEvent({ env: secrets, tracking, consent: false, event: purchase, fetcher })).toEqual({ meta: false, tiktok: false, ga4: false })
    expect(fetcher).not.toHaveBeenCalled()
    expect(await dispatchServerEvent({ env: secrets, tracking, consent: true, event: purchase, fetcher })).toEqual({ meta: true, tiktok: true, ga4: true })
    expect(fetcher).toHaveBeenCalledTimes(3)
    const noConsentNeeded = await dispatchServerEvent({ env: { META_ACCESS_TOKEN: "m" }, tracking: { ...tracking, requireConsent: false }, consent: false, event: purchase, fetcher })
    expect(noConsentNeeded).toEqual({ meta: true, tiktok: false, ga4: false })
  })
})

describe("event input", () => {
  const base = { event: "AddToCart", eventId: "0b7a1f2e-1111-4222-8333-444455556666", sessionId: "ses_aaaaaaaaaaaa", visitorId: "vis_aaaaaaaaaaaa" }

  it("accepts a valid event and defaults the rest", () => {
    const parsed = trackingEventInput.parse({ ...base, items: [{ id: "p1", price: 10 }] })
    expect(parsed).toMatchObject({ currency: "BDT", source: "direct", path: "/", context: { consent: false } })
    expect(parsed.items[0]?.quantity).toBe(1)
  })

  it("rejects an unknown event, a short id and a negative price", () => {
    expect(trackingEventInput.safeParse({ ...base, event: "Nope" }).success).toBe(false)
    expect(trackingEventInput.safeParse({ ...base, eventId: "x" }).success).toBe(false)
    expect(trackingEventInput.safeParse({ ...base, items: [{ id: "p1", price: -1 }] }).success).toBe(false)
  })

  it("drops a malformed cookie value instead of refusing the event", () => {
    const parsed = trackingEventInput.parse({ ...base, context: { fbp: "not a cookie!", gaClientId: "1.2", consent: true } })
    expect(parsed.context.fbp).toBeUndefined()
    expect(parsed.context.gaClientId).toBe("1.2")
  })
})

describe("handleTrackingEvent", () => {
  let env: ReturnType<typeof createTestEnv>
  const input = (over: Record<string, unknown> = {}) =>
    trackingEventInput.parse({ event: "ViewContent", eventId: "0b7a1f2e-1111-4222-8333-444455556666", sessionId: "ses_aaaaaaaaaaaa", visitorId: "vis_aaaaaaaaaaaa", items: [{ id: "p1", price: 100 }], ...over })
  const run = (event: ReturnType<typeof input>) => handleTrackingEvent({ env: { ...secrets, DB: env.d1 } as never, db: env.db, event, clientIp: undefined, userAgent: "UA" })
  const count = (type: string) => (env.sqlite.prepare("SELECT count(*) AS n FROM storefront_events WHERE event_type = ?").all(type)[0] as { n: number }).n

  beforeEach(() => {
    env = createTestEnv()
    env.sqlite.exec("INSERT INTO categories (id, name, slug) VALUES ('c1', 'Rice', 'rice'); INSERT INTO products (id, category_id, name) VALUES ('p1', 'c1', 'Rice')")
    env.sqlite.exec("INSERT INTO tracking_settings (id, meta_pixel_id, meta_enabled, require_consent) VALUES (1, '123456789012345', 1, 1)")
  })

  it("records first-party without consent but forwards nothing", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"))
    const result = await run(input())
    await result.forward
    expect(result.recorded).toBe(true)
    expect(count("product_view")).toBe(1)
    expect(fetcher).not.toHaveBeenCalled()
    fetcher.mockRestore()
  })

  it("forwards to Meta with consent and records first-party once per event id", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"))
    const first = await run(input({ context: { consent: true } }))
    await first.forward
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init.body)).data[0].event_id).toBe("0b7a1f2e-1111-4222-8333-444455556666")
    // The same view sent again (for example after the visitor agreed to cookies) is not a second first-party view; Meta drops the repeat by event id.
    const again = await run(input({ context: { consent: true } }))
    await again.forward
    expect(again.recorded).toBe(false)
    expect(count("product_view")).toBe(1)
    expect(fetcher).toHaveBeenCalledTimes(2)
    fetcher.mockRestore()
  })

  it("records begin_checkout in first-party analytics", async () => {
    await run(input({ event: "InitiateCheckout", eventId: "chk_aaaaaaaaaaaa" }))
    expect(count("begin_checkout")).toBe(1)
  })

  it("records a purchase only for a real order and never forwards it", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"))
    expect((await run(input({ event: "Purchase", eventId: "BG-261204-NOORDER" }))).recorded).toBe(false)
    env.sqlite.prepare("INSERT INTO orders (id, order_number, customer_name, customer_phone, order_status, delivery_fee, shipping_address_snapshot) VALUES ('o1', 'BG-261204-ABCDEF', 'R', '+8801712345678', 'pending', 0, 'x')").run()
    const result = await run(input({ event: "Purchase", eventId: "BG-261204-ABCDEF", context: { consent: true } }))
    expect(result).toEqual({ recorded: true, forward: null })
    expect(count("purchase")).toBe(1)
    expect(fetcher).not.toHaveBeenCalled()
    fetcher.mockRestore()
  })
})

describe("trackPlacedOrder", () => {
  it("sends the server total, the order number as event id, the hashed phone and the browser's page and cookies", async () => {
    const env = createTestEnv()
    const sql = (text: string) => env.sqlite.exec(text)
    sql("INSERT INTO categories (id, name, slug) VALUES ('c1', 'Rice', 'rice'); INSERT INTO products (id, category_id, name) VALUES ('p1', 'c1', 'Rice')")
    sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
    sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, stock_quantity, low_stock_threshold, status) VALUES ('v1', 'p1', 'SKU-1', 'u1', 1, 10000, 20, 5, 'active')")
    sql("INSERT INTO customers (id, name, phone) VALUES ('cust-9', 'Rahim', '+8801712345678')")
    sql("INSERT INTO tracking_settings (id, meta_pixel_id, meta_enabled, require_consent) VALUES (1, '123456789012345', 1, 1)")
    sql("INSERT INTO orders (id, order_number, customer_name, customer_phone, order_status, delivery_fee, shipping_address_snapshot) VALUES ('o1', 'BG-261204-ABCDEF', 'Rahim', '+8801712345678', 'pending', 0, 'x')")
    sql("INSERT INTO order_items (id, order_id, variant_id, product_name, unit_label, quantity, unit_price) VALUES ('i1', 'o1', 'v1', 'Rice', '1 pc', 2, 10000)")
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"))
    const run = (consent: boolean) =>
      trackPlacedOrder({
        env: { ...secrets, DB: env.d1 } as never,
        db: env.db,
        order: { id: "o1", orderNumber: "BG-261204-ABCDEF", totalAmount: 20000 },
        customer: { phone: "০১৭১২৩৪৫৬৭৮", name: "Rahim Uddin" },
        context: { pageUrl: "https://shop.example/checkout", fbp: "fb.1.1700000000000.123", consent },
        clientIp: undefined,
        userAgent: "UA",
      })
    await run(false)
    expect(fetcher).not.toHaveBeenCalled()
    await run(true)
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    const event = JSON.parse(String(init.body)).data[0]
    expect(event).toMatchObject({ event_name: "Purchase", event_id: "BG-261204-ABCDEF", event_source_url: "https://shop.example/checkout" })
    expect(event.custom_data).toMatchObject({ value: 200, content_ids: ["p1"], num_items: 2 })
    expect(event.user_data.ph).toEqual([await sha256Hex("8801712345678")])
    expect(event.user_data.external_id).toEqual([await sha256Hex("cust-9")])
    expect(event.user_data).not.toHaveProperty("client_ip_address")
    fetcher.mockRestore()
  })
})
