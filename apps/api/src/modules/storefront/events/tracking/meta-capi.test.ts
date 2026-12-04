import { describe, expect, it, vi } from "vitest"

import type { TrackingConfig } from "../../../admin/settings/store"
import { maskSecret } from "../../../admin/settings/service"
import { isBot } from "./bots"
import { dispatchServerEvent } from "./dispatch"
import { META_GRAPH_VERSION, buildMetaPayload, postWithRetry, sendMetaEvent, sendMetaTestEvent } from "./meta"
import type { ServerEvent } from "./types"
import { hashIdentity, sha256Hex } from "./user-data"

const tracking: TrackingConfig = {
  metaPixelId: "123456789012345",
  metaTestEventCode: "",
  metaEnabled: true,
  googleAnalyticsId: "",
  gtmContainerId: "",
  tiktokPixelId: "",
  requireConsent: false,
  events: { PageView: true, ViewContent: true, AddToCart: true, InitiateCheckout: true, Purchase: true, Search: true, AddPaymentInfo: true, AddToWishlist: true, CompleteRegistration: true },
}
const event: ServerEvent = { name: "AddPaymentInfo", eventId: "evt-12345678", currency: "BDT", value: 100, items: [{ id: "p1", price: 100, quantity: 1 }], context: {} }
const noSleep = vi.fn(async () => {})

describe("identity hashing", () => {
  it("lower-cases and trims an email before hashing, and drops one that is not an address", async () => {
    expect((await hashIdentity({ email: "  Rahim@Example.COM " })).email).toBe(await sha256Hex("rahim@example.com"))
    expect((await hashIdentity({ email: "not-an-email" })).email).toBeUndefined()
  })
  it("puts the email in user_data.em and the search term in custom_data", async () => {
    const body = (await buildMetaPayload({ ...event, name: "Search", searchString: "rice", identity: { email: "a@b.co" } })) as { data: { user_data: Record<string, unknown>; custom_data: Record<string, unknown> }[] }
    expect(body.data[0]?.user_data.em).toEqual([await sha256Hex("a@b.co")])
    expect(body.data[0]?.custom_data.search_string).toBe("rice")
  })
})

describe("Graph API delivery", () => {
  it("uses the current Graph version", async () => {
    const fetcher = vi.fn(async () => new Response("{}"))
    await sendMetaEvent({ tracking, accessToken: "tok", event, fetcher })
    expect((fetcher.mock.calls[0] as unknown as [string])[0]).toContain(`/${META_GRAPH_VERSION}/123456789012345/events`)
    expect(META_GRAPH_VERSION).toMatch(/^v\d+\.0$/)
  })
  it("retries a 5xx with back-off and then succeeds", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 503 })).mockResolvedValueOnce(new Response("{}", { status: 500 })).mockResolvedValueOnce(new Response("{}", { status: 200 }))
    const sleep = vi.fn(async () => {})
    expect(await sendMetaEvent({ tracking, accessToken: "tok", event, fetcher, sleep })).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls.map((c) => (c as unknown as [number])[0])).toEqual([250, 500])
  })
  it("gives up after three attempts on a persistent 5xx, never throwing", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 502 }))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(await sendMetaEvent({ tracking, accessToken: "tok", event, fetcher, sleep: noSleep, requestId: "req-1" })).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(String(warn.mock.calls[0]?.[1])).toContain("req-1")
    warn.mockRestore()
  })
  it("does not retry a 4xx", async () => {
    const fetcher = vi.fn(async () => new Response('{"error":{"message":"bad token"}}', { status: 400 }))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(await sendMetaEvent({ tracking, accessToken: "tok", event, fetcher, sleep: noSleep })).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
  it("retries a network error and returns false when it keeps failing", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("offline")
    })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(await sendMetaEvent({ tracking, accessToken: "tok", event, fetcher, sleep: noSleep })).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(3)
    await expect(postWithRetry("1", "t", {}, fetcher, noSleep)).rejects.toThrow("offline")
    warn.mockRestore()
  })
})

describe("development mock", () => {
  it("logs instead of calling Graph when development has no token, and sends for real with one", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {})
    const fetcher = vi.fn(async () => new Response("{}"))
    const dev = { ENVIRONMENT: "development" as const }
    const sent = await dispatchServerEvent({ env: dev, tracking, consent: true, event, fetcher })
    expect(sent.meta).toBe(true)
    expect(fetcher).not.toHaveBeenCalled()
    expect(String(info.mock.calls[0]?.[0])).toContain("[meta-capi:dev-mock]")
    expect(String(info.mock.calls[0]?.[0])).toContain("evt-12345678")
    await dispatchServerEvent({ env: { ...dev, META_ACCESS_TOKEN: "real" }, tracking, consent: true, event, fetcher })
    expect(fetcher).toHaveBeenCalledTimes(1)
    info.mockRestore()
  })
  it("sends nothing in production without a token", async () => {
    const fetcher = vi.fn(async () => new Response("{}"))
    expect((await dispatchServerEvent({ env: { ENVIRONMENT: "production" }, tracking, consent: true, event, fetcher })).meta).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it("mocks the admin test event", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {})
    const result = await sendMetaTestEvent({ pixelId: "123456789012345", accessToken: undefined, mock: true, eventName: "Purchase" })
    expect(result).toMatchObject({ ok: true, mocked: true, eventsReceived: 1 })
    info.mockRestore()
  })
})

describe("helpers", () => {
  it("masks a secret to its last four characters", () => {
    expect(maskSecret("EAAGabcdefghijkl1234")).toBe("••••1234")
    expect(maskSecret("short")).toBe("••••")
    expect(maskSecret("  ")).toBeNull()
    expect(maskSecret(undefined)).toBeNull()
  })
  it("recognises crawlers and link previews but not phones", () => {
    expect(isBot("facebookexternalhit/1.1")).toBe(true)
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true)
    expect(isBot("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36")).toBe(false)
    expect(isBot(undefined)).toBe(false)
  })
})
