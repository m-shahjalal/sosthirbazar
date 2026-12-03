import type { MiddlewareHandler } from "hono"

import type { AppEnv } from "../lib/types"

/**
 * Public catalog caching for GET /storefront/catalog and /storefront/products/:slug. /storefront/settings is not cached: it is a few single-row
 * reads and an admin save must show on the next storefront load.
 *
 * Staleness window: edge cache entries live s-maxage=60s, then may be served stale for up to 300s
 * while revalidating. Admin writes do not purge, so a change can take up to ~60s (browser max-age
 * applies too) and at most ~6 minutes in the worst case to appear publicly.
 */
const CACHE_CONTROL = "public, max-age=30, s-maxage=60, stale-while-revalidate=300"

const CACHEABLE = [/^\/storefront\/catalog$/, /^\/storefront\/products\/[^/]+$/]

async function weakEtag(body: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", body)
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
  return `W/"${hex}"`
}

function notModified(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false
  const strip = (v: string) => v.trim().replace(/^W\//, "")
  return ifNoneMatch.split(",").some((v) => v.trim() === "*" || strip(v) === strip(etag))
}

export const publicCache: MiddlewareHandler<AppEnv> = async (c, next) => {
  const path = new URL(c.req.url).pathname
  if (c.req.method !== "GET" || !CACHEABLE.some((r) => r.test(path))) return next()

  const cache = (caches as unknown as { default: Cache }).default
  const key = new Request(c.req.url, { method: "GET" })
  let hit: Response | undefined
  try {
    hit = await cache.match(key)
  } catch {
    hit = undefined
  }

  let res: Response
  if (hit) {
    res = new Response(hit.body, hit)
    res.headers.set("x-cache", "HIT")
  } else {
    await next()
    const out = c.res
    if (out.status !== 200) return
    const body = await out.arrayBuffer()
    const headers = new Headers(out.headers)
    headers.set("Cache-Control", CACHE_CONTROL)
    headers.set("ETag", await weakEtag(body))
    const fresh = new Response(body, { status: 200, headers })
    try {
      // Stored copy carries no request-specific headers (CORS, request id).
      const stored = fresh.clone()
      stored.headers.delete("access-control-allow-origin")
      stored.headers.delete("access-control-allow-credentials")
      stored.headers.delete("x-request-id")
      stored.headers.set("Cache-Control", "public, max-age=60")
      c.executionCtx.waitUntil(cache.put(key, stored))
    } catch {
      // Cache unavailable (for example in some local setups): serve uncached.
    }
    res = fresh
    res.headers.set("x-cache", "MISS")
  }

  res.headers.set("Cache-Control", CACHE_CONTROL)
  const etag = res.headers.get("ETag") ?? ""
  if (notModified(c.req.header("if-none-match"), etag)) {
    const h = new Headers(res.headers)
    h.delete("content-length")
    h.delete("content-type")
    c.res = new Response(null, { status: 304, headers: h })
    return
  }
  c.res = res
}
