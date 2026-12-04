import { z } from "@hono/zod-openapi"

import type { EffectiveDiscountStatus } from "../../../database/schema"
import { fromPaisa, fromPaisaOrNull, toPaisa } from "../../../lib/money"

export type DiscountStatus = EffectiveDiscountStatus

/** "fixed" values are taka on the wire and paisa in the database; percentages are plain percents. */
export const discountValueToStored = (type: string, value: number) =>
  type === "fixed" ? toPaisa(value) : type === "percentage" ? value : 0

export const discountValueFromStored = (type: string, value: number) => (type === "fixed" ? fromPaisa(value) : value)

export function discountShapeError(type: string, value: number): string | null {
  if (type === "percentage" && !(value > 0 && value <= 100)) return "A percentage discount must be more than 0 and at most 100"
  if (type === "fixed" && !(value > 0 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6)) {
    return "A fixed discount must be more than 0, with at most 2 decimals"
  }
  return null
}

/** Dhaka calendar date, YYYY-MM-DD (the database CHECKs date(x) = x). */
export const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31")

/** The cross-field rules the discounts CHECKs enforce, as messages instead of a failed insert. */
export function discountRulesError(next: { type: string; maxDiscountAmount: number | null; startsAt: string | null; endsAt: string | null }): string | null {
  for (const date of [next.startsAt, next.endsAt]) {
    if (date === null) continue
    const parsed = new Date(`${date}T00:00:00Z`)
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return `${date} is not a real date`
  }
  if (next.startsAt !== null && next.endsAt !== null && next.endsAt < next.startsAt) return "The end date cannot be before the start date"
  if (next.maxDiscountAmount !== null && next.type !== "percentage") return "A maximum discount only applies to percentage discounts"
  return null
}

export function discountToTaka<
  T extends { type: string; value: number; minOrderAmount: number; maxDiscountAmount: number | null },
>(row: T) {
  return {
    ...row,
    value: discountValueFromStored(row.type, row.value),
    minOrderAmount: fromPaisa(row.minOrderAmount),
    maxDiscountAmount: fromPaisaOrNull(row.maxDiscountAmount),
  }
}
