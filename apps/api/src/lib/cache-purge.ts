import type { Bindings } from "./types"

/**
 * Edge cache purge by tag (Cloudflare `purge_cache` with `tags`). The public GETs send `Cache-Tag`; an admin write that
 * changes what they show calls `purgeTags` with the tags it affects (see specs/006-storefront-redesign/contracts/api.md).
 *
 * Without `CF_ZONE_IDS` and `CF_PURGE_TOKEN` nothing is purged and the response TTL applies (local development).
 * A failure never fails the write: it is logged and `CACHE_PURGE_FAILED` is returned so the admin can show a warning.
 */

export const CACHE_PURGE_FAILED = "CACHE_PURGE_FAILED"
const DEFAULT_API_BASE = "https://api.cloudflare.com/client/v4"
/** Cloudflare accepts at most 30 tags per purge request. */
const TAGS_PER_REQUEST = 30
const TIMEOUT_MS = 4000

export type PurgeEnv = Pick<Bindings, "CF_ZONE_IDS" | "CF_PURGE_TOKEN" | "CF_API_BASE">

export const purgeConfigured = (env: PurgeEnv): boolean => zoneIds(env).length > 0 && Boolean(env.CF_PURGE_TOKEN)

export function zoneIds(env: Pick<Bindings, "CF_ZONE_IDS">): string[] {
  return (env.CF_ZONE_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
}

/** Distinct, non-empty tags, in the order given. Cache tags never contain commas or spaces. */
export function normalizeTags(tags: readonly string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0 && tag.length <= 1024 && !/[,\s]/.test(tag)))]
}

/**
 * Purges the tags in every configured zone. Returns the warnings to put on the admin response: `[]` when it worked or when
 * purging is not configured, `["CACHE_PURGE_FAILED"]` when any request failed.
 */
export async function purgeTags(c: { env: PurgeEnv }, tags: readonly string[], fetcher: typeof fetch = fetch): Promise<string[]> {
  const wanted = normalizeTags(tags)
  const zones = zoneIds(c.env)
  const token = c.env.CF_PURGE_TOKEN
  if (wanted.length === 0 || zones.length === 0 || !token) return []
  const base = (c.env.CF_API_BASE ?? DEFAULT_API_BASE).replace(/\/+$/, "")
  const chunks: string[][] = []
  for (let i = 0; i < wanted.length; i += TAGS_PER_REQUEST) chunks.push(wanted.slice(i, i + TAGS_PER_REQUEST))

  const results = await Promise.all(
    zones.flatMap((zone) =>
      chunks.map(async (chunk) => {
        try {
          const response = await fetcher(`${base}/zones/${encodeURIComponent(zone)}/purge_cache`, {
            method: "POST",
            headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
            body: JSON.stringify({ tags: chunk }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          })
          const body = (await response.json().catch(() => null)) as { success?: boolean } | null
          if (!response.ok || body?.success === false) throw new Error(`purge answered ${response.status}`)
          return true
        } catch (error) {
          console.error(JSON.stringify({ level: "warn", msg: "cache purge failed", zone, tags: chunk, error: error instanceof Error ? error.message : String(error) }))
          return false
        }
      }),
    ),
  )
  return results.every(Boolean) ? [] : [CACHE_PURGE_FAILED]
}

/** `{ warnings }` to spread into an admin response body only when there is something to say. */
export const withWarnings = (warnings: readonly string[]): { warnings?: string[] } => (warnings.length > 0 ? { warnings: [...warnings] } : {})
