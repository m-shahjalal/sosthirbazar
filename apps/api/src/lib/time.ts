/** Timestamps are ISO 8601 UTC with milliseconds and a Z. The same format the database defaults write. */
export const nowIso = (): string => new Date().toISOString()

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000

/** The calendar date (YYYY-MM-DD) in Asia/Dhaka (UTC+6, no DST) at the given instant. */
export function dhakaDate(at: Date = new Date()): string {
  return new Date(at.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10)
}

/** SQL text for the Dhaka calendar date of an ISO UTC timestamp column. */
export const dhakaDayOf = (column: string): string => `substr(datetime(${column}, '+6 hours'), 1, 10)`

/** Seconds from `at` to the next Dhaka midnight (the shuffle seed and collection windows change there). Always 1 to 86400. */
export function secondsToDhakaMidnight(at: Date = new Date()): number {
  const local = at.getTime() + DHAKA_OFFSET_MS
  const dayMs = 24 * 60 * 60 * 1000
  const next = Math.floor(local / dayMs) * dayMs + dayMs
  return Math.max(1, Math.ceil((next - local) / 1000))
}
