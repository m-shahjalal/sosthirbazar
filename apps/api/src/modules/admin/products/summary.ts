import { dhakaDate } from "../../../lib/time"

/** Pure helpers of GET /admin/products/:id/summary (the queries live in modules/admin/products.ts). */

export const summaryDays = 30
const DAY_MS = 24 * 60 * 60 * 1000

export interface DailyRow {
  date: string
  units: number
  /** Paisa. */
  revenue: number
}

/** One entry per Dhaka calendar day of the window ending at `now` (oldest first); days without sales are zero. */
export function fillDays(rows: readonly DailyRow[], now: Date = new Date(), days: number = summaryDays): DailyRow[] {
  const byDate = new Map(rows.map((row) => [row.date, row]))
  const out: DailyRow[] = []
  for (let back = days - 1; back >= 0; back -= 1) {
    const date = dhakaDate(new Date(now.getTime() - back * DAY_MS))
    out.push(byDate.get(date) ?? { date, units: 0, revenue: 0 })
  }
  return out
}

/** The first day of the window as an ISO instant, i.e. the Dhaka midnight `days - 1` days before today. */
export function windowStartIso(now: Date = new Date(), days: number = summaryDays): string {
  const first = dhakaDate(new Date(now.getTime() - (days - 1) * DAY_MS))
  return new Date(`${first}T00:00:00.000+06:00`).toISOString()
}

/** Margin as a percent of revenue (one decimal), or null when revenue is zero. */
export function marginPercent(revenue: number, cost: number): number | null {
  if (revenue <= 0) return null
  return Math.round(((revenue - cost) / revenue) * 1000) / 10
}

/** Category names from the root down to the category, following parent ids. Cycle safe. */
export function categoryTrail<T extends { id: string; parentId: string | null; name: string }>(all: readonly T[], id: string): { id: string; name: string }[] {
  const byId = new Map(all.map((category) => [category.id, category]))
  const trail: { id: string; name: string }[] = []
  const seen = new Set<string>()
  let current = byId.get(id)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    trail.unshift({ id: current.id, name: current.name })
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return trail
}
