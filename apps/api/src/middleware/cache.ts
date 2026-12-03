import type { MiddlewareHandler } from "hono"

import { secondsToDhakaMidnight } from "../lib/time"
import type { AppEnv } from "../lib/types"

/**
 * Edge caching of the public storefront GETs and the headers that make purging possible.
 *
 * - Only the paths in `CACHEABLE` are cached, and only when the request is not a preview. Everything else (settings,
 *   order lookups, the account routes, `/admin`) is never cached: admin and preview responses send `private, no-store`.
 * - A route declares its purge tags with `c.set("cacheTags", [...])`; they leave as `Cache-Tag` (Cloudflare strips it
 *   before the browser). A route whose content changes at a known moment (a collection window edge) sets `cacheUntil`.
 * - Freshness: `s-maxage` is `min(60, seconds to the next Dhaka midnight, seconds to cacheUntil)`, so a response never
 *   outlives a schedule edge or the daily shuffle seed. Browsers keep it at most 30 seconds. An admin write purges the
 *   tag; without a purge token the TTL is the only expiry.
 * - ETag and 304 handling stay as before.
 */
export const MAX_EDGE_SECONDS = 60
const MAX_BROWSER_SECONDS = 30
const STALE_SECONDS = 300

/** Public GETs that may be cached, by path. Add a route here only when it declares its tags. */
export const CACHEABLE: readonly RegExp[] = [
  /^\/storefront\/catalog$/,
  /^\/storefront\/products$/,
  /^\/storefront\/products\/[^/]+$/,
  /^\/storefront\/menus\/[^/]+$/,
  /^\/storefront\/categories\/tree$/,
  /^\/storefront\/categories\/by-slug\/[^/]+$/,
  /^\/storefront\/collections\/[^/]+$/,
  /^\/storefront\/home$/,
  /^\/storefront\/search\/suggest$/,
]

/** Edge lifetime in seconds for a response generated at `now`. */
export function edgeSeconds(now: Date, until?: number): number {
  let seconds = Math.min(MAX_EDGE_SECONDS, secondsToDhakaMidnight(now))
  if (until !== undefined) seconds = Math.min(seconds, Math.ceil((until - now.getTime()) / 1000))
  return Math.max(1, seconds)
}

export function cacheControl(seconds: number): string {
  // stale-while-revalidate would let a purged or expired response live on, so it is only allowed when it cannot cross an edge.
  const stale = seconds >= MAX_EDGE_SECONDS ? `, stale-while-revalidate=${STALE_SECONDS}` : ""
  return `public, max-age=${Math.min(MAX_BROWSER_SECONDS, seconds)}, s-maxage=${seconds}${stale}`
}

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

const NO_STORE = "private, no-store"
const STORED_CONTROL = "x-edge-cache-control"
const STORED_TAGS = "x-edge-cache-tags"

export const publicCache: MiddlewareHandler<AppEnv> = async (c, next) => {
  const url = new URL(c.req.url)
  const path = url.pathname

  // Preview and admin are never cached, whatever the method.
  if (path.startsWith("/admin") || url.searchParams.has("preview")) {
    await next()
    try {
      c.res.headers.set("Cache-Control", NO_STORE)
    } catch {
      c.res = new Response(c.res.body, { status: c.res.status, headers: { ...Object.fromEntries(c.res.headers), "Cache-Control": NO_STORE } })
    }
    return
  }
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
    const control = res.headers.get(STORED_CONTROL)
    const tags = res.headers.get(STORED_TAGS)
    res.headers.delete(STORED_CONTROL)
    res.headers.delete(STORED_TAGS)
    if (control) res.headers.set("Cache-Control", control)
    if (tags) res.headers.set("Cache-Tag", tags)
  } else {
    await next()
    const out = c.res
    if (out.status !== 200) return
    const now = new Date()
    const seconds = edgeSeconds(now, c.get("cacheUntil"))
    const tags = [...new Set(c.get("cacheTags") ?? [])].join(",")
    const control = cacheControl(seconds)
    const body = await out.arrayBuffer()
    const headers = new Headers(out.headers)
    headers.set("Cache-Control", control)
    headers.set("ETag", await weakEtag(body))
    if (tags) headers.set("Cache-Tag", tags)
    const fresh = new Response(body, { status: 200, headers })
    try {
      // The stored copy carries no request-specific headers (CORS, request id); its own max-age is the edge TTL.
      const stored = fresh.clone()
      stored.headers.delete("access-control-allow-origin")
      stored.headers.delete("access-control-allow-credentials")
      stored.headers.delete("x-request-id")
      stored.headers.set("Cache-Control", `public, max-age=${seconds}`)
      stored.headers.set(STORED_CONTROL, control)
      if (tags) stored.headers.set(STORED_TAGS, tags)
      c.executionCtx.waitUntil(cache.put(key, stored))
    } catch {
      // Cache unavailable (for example in some local setups): serve uncached.
    }
    res = fresh
    res.headers.set("x-cache", "MISS")
  }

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
