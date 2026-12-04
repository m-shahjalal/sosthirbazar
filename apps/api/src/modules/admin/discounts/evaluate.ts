import { eq, type SQL, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { type Discount, discounts, type EffectiveDiscountStatus } from "../../../database/schema"
import { dhakaDate } from "../../../lib/time"

/** How many orders used the discount: the only record of usage (nothing is counted in a column). */
export const discountUsageSql = sql<number>`(select count(*) from orders o where o.discount_id = discounts.id)`

/**
 * Status as customers experience it. The stored status is only the admin's switch (active or
 * disabled); the dates and the number of orders that used the code decide scheduled and expired,
 * so lists never show a stale label.
 */
export function effectiveDiscountStatus(today: string = dhakaDate()): SQL<EffectiveDiscountStatus> {
  return sql<EffectiveDiscountStatus>`case
    when ${discounts.status} = 'disabled' then 'disabled'
    when ${discounts.endsAt} is not null and ${discounts.endsAt} < ${today} then 'expired'
    when ${discounts.startsAt} is not null and ${discounts.startsAt} > ${today} then 'scheduled'
    when ${discounts.usageLimit} is not null and ${discountUsageSql} >= ${discounts.usageLimit} then 'expired'
    else 'active'
  end`
}

/** True when the code has reached its usage limit (the database refuses further orders). */
export async function isDiscountExhausted(db: Db, discountId: string): Promise<boolean> {
  const row = await db
    .select({ exhausted: sql<number>`${discounts.usageLimit} is not null and ${discountUsageSql} >= ${discounts.usageLimit}`.mapWith(Number) })
    .from(discounts)
    .where(eq(discounts.id, discountId))
    .get()
  return row?.exhausted === 1
}

export type DiscountEvaluation =
  | { valid: false; code: string; reason: DiscountFailure; message: string; minOrderAmount?: number }
  | {
      valid: true
      code: string
      discount: Discount
      /** Paisa taken off the subtotal. */
      discountAmount: number
      /** True when delivery is free because of this code. */
      freeDelivery: boolean
    }

/** Stable machine codes for why a promo code was refused, so a client can show its own text. The message stays as a Bangla fallback. */
export type DiscountFailure = "NOT_FOUND_OR_EXPIRED" | "USAGE_LIMIT_REACHED" | "MIN_ORDER_NOT_MET"

const invalid = (code: string, reason: DiscountFailure, message: string, extra: { minOrderAmount?: number } = {}): DiscountEvaluation => ({ valid: false, code, reason, message, ...extra })

const bengaliNumber = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 })

/** What a discount takes off a subtotal (paisa) and whether it makes delivery free. The one place the amount is computed. */
export function discountEffect(disc: Pick<Discount, "type" | "value" | "maxDiscountAmount">, subtotalPaisa: number): { discountAmount: number; freeDelivery: boolean } {
  if (disc.type === "fixed") return { discountAmount: Math.min(disc.value, subtotalPaisa), freeDelivery: false }
  if (disc.type === "percentage") {
    let discountAmount = Math.round((subtotalPaisa * disc.value) / 100)
    if (disc.maxDiscountAmount !== null) discountAmount = Math.min(discountAmount, disc.maxDiscountAmount)
    return { discountAmount: Math.min(discountAmount, subtotalPaisa), freeDelivery: false }
  }
  return { discountAmount: 0, freeDelivery: true }
}

/**
 * The one set of promo rules, used by /discounts/validate and by order placement: the code exists,
 * is active and inside its dates, the subtotal reaches the minimum, and usage is left.
 * Amounts are integer paisa.
 */
export async function evaluateDiscount(db: Db, rawCode: string, subtotalPaisa: number): Promise<DiscountEvaluation> {
  const code = rawCode.trim().toUpperCase()
  const today = dhakaDate()

  const disc = await db
    .select()
    .from(discounts)
    .where(sql`upper(${discounts.code}) = ${code} and ${discounts.deletedAt} is null and ${effectiveDiscountStatus(today)} = 'active'`)
    .get()
  if (!disc) {
    // An exhausted code reads as "expired" above; say so explicitly when we can.
    const exhausted = await db
      .select({ id: discounts.id })
      .from(discounts)
      .where(sql`upper(${discounts.code}) = ${code} and ${discounts.deletedAt} is null and ${discounts.status} = 'active' and ${discounts.usageLimit} is not null and ${discountUsageSql} >= ${discounts.usageLimit}`)
      .get()
    return exhausted
      ? invalid(code, "USAGE_LIMIT_REACHED", "এই প্রোমো কোডটির ব্যবহার সীমা শেষ হয়েছে")
      : invalid(code, "NOT_FOUND_OR_EXPIRED", "অবৈধ বা মেয়াদোত্তীর্ণ প্রোমো কোড")
  }

  if (subtotalPaisa < disc.minOrderAmount) {
    const minOrderAmount = disc.minOrderAmount / 100
    return invalid(code, "MIN_ORDER_NOT_MET", `ন্যূনতম ৳${bengaliNumber.format(minOrderAmount)} অর্ডারে এই কোডটি প্রযোজ্য`, { minOrderAmount })
  }
  if (await isDiscountExhausted(db, disc.id)) {
    return invalid(code, "USAGE_LIMIT_REACHED", "এই প্রোমো কোডটির ব্যবহার সীমা শেষ হয়েছে")
  }

  const { discountAmount, freeDelivery } = discountEffect(disc, subtotalPaisa)
  return { valid: true, code, discount: disc, discountAmount, freeDelivery }
}
