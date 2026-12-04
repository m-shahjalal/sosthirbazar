import { describe, expect, it, vi } from "vitest"

import { CACHE_PURGE_FAILED, normalizeTags, purgeConfigured, purgeTags, withWarnings } from "./cache-purge"

const env = { CF_ZONE_IDS: "zone-a, zone-b", CF_PURGE_TOKEN: "secret-token", CF_API_BASE: "http://stub.test/client/v4/" }
const ok = () => new Response(JSON.stringify({ success: true }), { status: 200 })

describe("purgeTags", () => {
  it("posts the tags to every zone with the bearer token", async () => {
    const fetcher = vi.fn(async () => ok())
    expect(await purgeTags({ env }, ["home", "menu:main"], fetcher as never)).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(2)
    const calls = fetcher.mock.calls as unknown as [string, RequestInit][]
    expect(calls.map(([url]) => url).sort()).toEqual(["http://stub.test/client/v4/zones/zone-a/purge_cache", "http://stub.test/client/v4/zones/zone-b/purge_cache"])
    const init = calls[0]?.[1]
    expect(init?.method).toBe("POST")
    expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe("Bearer secret-token")
    expect(JSON.parse(String(init?.body))).toEqual({ tags: ["home", "menu:main"] })
  })

  it("splits more than 30 tags into several requests", async () => {
    const fetcher = vi.fn(async () => ok())
    const tags = Array.from({ length: 65 }, (_, i) => `product:${i}`)
    await purgeTags({ env: { ...env, CF_ZONE_IDS: "zone-a" } }, tags, fetcher as never)
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it("does nothing without zones, a token or tags", async () => {
    const fetcher = vi.fn(async () => ok())
    expect(await purgeTags({ env: {} }, ["home"], fetcher as never)).toEqual([])
    expect(await purgeTags({ env: { CF_ZONE_IDS: "zone-a" } }, ["home"], fetcher as never)).toEqual([])
    expect(await purgeTags({ env }, [], fetcher as never)).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("turns an HTTP failure, an API failure and a network error into one warning, without throwing", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(await purgeTags({ env }, ["home"], (async () => new Response("{}", { status: 500 })) as never)).toEqual([CACHE_PURGE_FAILED])
    expect(await purgeTags({ env }, ["home"], (async () => new Response(JSON.stringify({ success: false }), { status: 200 })) as never)).toEqual([CACHE_PURGE_FAILED])
    expect(await purgeTags({ env }, ["home"], (async () => Promise.reject(new Error("offline"))) as never)).toEqual([CACHE_PURGE_FAILED])
    expect(quiet).toHaveBeenCalled()
    quiet.mockRestore()
  })

  it("warns when only one zone fails", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {})
    const fetcher = vi.fn(async (url: string) => (url.includes("zone-b") ? new Response("{}", { status: 403 }) : ok()))
    expect(await purgeTags({ env }, ["home"], fetcher as never)).toEqual([CACHE_PURGE_FAILED])
    quiet.mockRestore()
  })
})

describe("helpers", () => {
  it("normalises tags", () => {
    expect(normalizeTags(["home", " home ", "", "a b", "x,y", "menu:main"])).toEqual(["home", "menu:main"])
  })
  it("reports whether purging is configured", () => {
    expect(purgeConfigured(env)).toBe(true)
    expect(purgeConfigured({})).toBe(false)
  })
  it("adds warnings only when there are some", () => {
    expect(withWarnings([])).toEqual({})
    expect(withWarnings([CACHE_PURGE_FAILED])).toEqual({ warnings: [CACHE_PURGE_FAILED] })
  })
})
