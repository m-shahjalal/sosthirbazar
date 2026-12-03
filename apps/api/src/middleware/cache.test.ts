import { Hono } from "hono"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { AppEnv } from "../lib/types"
import { cacheControl, edgeSeconds, publicCache } from "./cache"

/** A minimal Workers cache: keyed by URL, honours nothing but put and match. */
function fakeCaches() {
  const store = new Map<string, Response>()
  return {
    default: {
      match: async (request: Request) => store.get(request.url)?.clone(),
      put: async (request: Request, response: Response) => void store.set(request.url, response.clone()),
    },
    store,
  }
}

const executionCtx = () => {
  const pending: Promise<unknown>[] = []
  return { ctx: { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext, settle: () => Promise.all(pending) }
}

function appFor(tags: string[] | undefined, until?: number) {
  let calls = 0
  const app = new Hono<AppEnv>()
  app.use("*", publicCache)
  const handler = (c: import("hono").Context<AppEnv>) => {
    calls++
    if (tags) c.set("cacheTags", tags)
    if (until !== undefined) c.set("cacheUntil", until)
    return c.json({ n: calls })
  }
  app.get("/storefront/menus/main", handler)
  app.get("/storefront/home", handler)
  app.get("/storefront/settings", handler)
  app.get("/storefront/orders/BG-1", handler)
  app.get("/admin/menus", handler)
  return { app, calls: () => calls }
}

let fake: ReturnType<typeof fakeCaches>
beforeEach(() => {
  fake = fakeCaches()
  vi.stubGlobal("caches", fake)
})
afterEach(() => vi.unstubAllGlobals())

describe("edge lifetime", () => {
  it("is 60 seconds, shortened to the next Dhaka midnight and to a schedule edge", () => {
    // 2026-12-03T10:00:00Z is 16:00 in Dhaka: eight hours to midnight.
    expect(edgeSeconds(new Date("2026-12-03T10:00:00Z"))).toBe(60)
    // 17:59:30Z is 23:59:30 in Dhaka.
    expect(edgeSeconds(new Date("2026-12-03T17:59:30Z"))).toBe(30)
    expect(edgeSeconds(new Date("2026-12-03T17:59:59.5Z"))).toBe(1)
    const now = new Date("2026-12-03T10:00:00Z")
    expect(edgeSeconds(now, now.getTime() + 12_000)).toBe(12)
    expect(edgeSeconds(now, now.getTime() - 5000)).toBe(1)
  })

  it("builds the header: browsers at most 30 seconds, no stale serving under 60", () => {
    expect(cacheControl(60)).toBe("public, max-age=30, s-maxage=60, stale-while-revalidate=300")
    expect(cacheControl(12)).toBe("public, max-age=12, s-maxage=12")
  })
})

describe("publicCache", () => {
  it("sends the declared tags, caches the response and serves the second request from the edge", async () => {
    const { app, calls } = appFor(["menu:main", "category-tree", "menu:main"])
    const { ctx, settle } = executionCtx()
    const first = await app.request("http://api.test/storefront/menus/main", {}, {}, ctx)
    await settle()
    expect(first.headers.get("x-cache")).toBe("MISS")
    expect(first.headers.get("Cache-Tag")).toBe("menu:main,category-tree")
    expect(first.headers.get("Cache-Control")).toMatch(/^public, max-age=\d+, s-maxage=\d+/)
    expect(first.headers.get("ETag")).toMatch(/^W\//)
    const second = await app.request("http://api.test/storefront/menus/main", {}, {}, ctx)
    expect(second.headers.get("x-cache")).toBe("HIT")
    expect(second.headers.get("Cache-Tag")).toBe("menu:main,category-tree")
    expect(second.headers.get("x-edge-cache-control")).toBeNull()
    expect(calls()).toBe(1)
  })

  it("answers 304 for a matching If-None-Match", async () => {
    const { app } = appFor(["home"])
    const { ctx, settle } = executionCtx()
    const first = await app.request("http://api.test/storefront/home", {}, {}, ctx)
    await settle()
    const etag = first.headers.get("ETag") ?? ""
    const again = await app.request("http://api.test/storefront/home", { headers: { "if-none-match": etag } }, {}, ctx)
    expect(again.status).toBe(304)
    expect(await again.text()).toBe("")
  })

  it("never caches a preview, and marks it no-store", async () => {
    const { app, calls } = appFor(["home"])
    const { ctx } = executionCtx()
    for (let i = 0; i < 2; i++) {
      const res = await app.request("http://api.test/storefront/home?preview=abc", {}, {}, ctx)
      expect(res.headers.get("Cache-Control")).toBe("private, no-store")
      expect(res.headers.get("Cache-Tag")).toBeNull()
    }
    expect(calls()).toBe(2)
    expect(fake.store.size).toBe(0)
  })

  it("marks admin responses no-store and never caches them", async () => {
    const { app } = appFor(["menu:main"])
    const res = await app.request("http://api.test/admin/menus", {}, {}, executionCtx().ctx)
    expect(res.headers.get("Cache-Control")).toBe("private, no-store")
    expect(fake.store.size).toBe(0)
  })

  it("leaves paths outside the allow-list alone (settings, order lookup)", async () => {
    const { app, calls } = appFor(["x"])
    const { ctx } = executionCtx()
    await app.request("http://api.test/storefront/settings", {}, {}, ctx)
    const order = await app.request("http://api.test/storefront/orders/BG-1", {}, {}, ctx)
    await app.request("http://api.test/storefront/settings", {}, {}, ctx)
    expect(calls()).toBe(3)
    expect(order.headers.get("x-cache")).toBeNull()
    expect(fake.store.size).toBe(0)
  })

  it("keeps the TTL under a schedule edge the route declares", async () => {
    const { app } = appFor(["home"], Date.now() + 7000)
    const res = await app.request("http://api.test/storefront/home", {}, {}, executionCtx().ctx)
    expect(res.headers.get("Cache-Control")).toMatch(/s-maxage=([1-7])(,|$)/)
  })

  it("does not cache errors", async () => {
    const app = new Hono<AppEnv>()
    app.use("*", publicCache)
    app.get("/storefront/home", (c) => c.json({ error: "x" }, 500))
    const res = await app.request("http://api.test/storefront/home", {}, {}, executionCtx().ctx)
    expect(res.status).toBe(500)
    expect(fake.store.size).toBe(0)
  })
})
