import { inArray } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { variants } from "../../../database/schema"
import { ConflictError } from "../../../lib/app-errors"
import { type AdjustmentError, maxAdjustmentItems } from "./stock"

export const adjustmentMessages: Record<AdjustmentError, string> = {
  empty: "Add at least one variant",
  too_many: `At most ${maxAdjustmentItems} variants per adjustment`,
  duplicate_variant: "A variant appears twice",
  item_shape: "Each item needs a change, or a counted quantity with the reason count",
  counted_needs_count: "A counted quantity needs the reason count",
  zero_delta: "A change cannot be 0",
  reason_sign: "The sign of the change does not fit the reason",
}

export function shortageError(shortages: { variantId: string; onHand: number }[]) {
  return new ConflictError("That change would take stock below zero", "STOCK_BELOW_ZERO", { shortages })
}

export async function readStock(db: Db, ids: readonly string[]) {
  const map = new Map<string, { onHand: number; continueSelling: boolean }>()
  for (let start = 0; start < ids.length; start += 90) {
    const rows = await db
      .select({ id: variants.id, onHand: variants.stockQuantity, continueSelling: variants.continueSelling })
      .from(variants)
      .where(inArray(variants.id, ids.slice(start, start + 90)))
    for (const row of rows) map.set(row.id, { onHand: row.onHand, continueSelling: row.continueSelling })
  }
  return map
}
