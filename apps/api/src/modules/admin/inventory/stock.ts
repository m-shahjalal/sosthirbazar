import { type SQL, sql } from "drizzle-orm"

/** Reasons an admin may pick by hand. The order-driven ones (order, cancel, refund) never come from a person. */
export const manualReasons = ["received", "damaged", "expired", "correction", "count"] as const
export type ManualReason = (typeof manualReasons)[number]

export const maxAdjustmentItems = 200
export const maxNoteLength = 500

export interface AdjustmentItem {
  variantId: string
  delta?: number | undefined
  counted?: number | undefined
}

export type AdjustmentError = "empty" | "too_many" | "duplicate_variant" | "item_shape" | "counted_needs_count" | "zero_delta" | "reason_sign"

/**
 * Rules that need no database: 1 to 200 items, no repeated variant, each item has exactly one of `delta`
 * (non-zero) or `counted` (only for the reason "count"), and the sign of a delta fits the reason
 * (received positive, damaged and expired negative, correction and count either). Returns the first problem
 * with the index of the offending item when it is about one, or null.
 */
export function checkAdjustment(reason: ManualReason, items: readonly AdjustmentItem[]): { error: AdjustmentError; index?: number } | null {
  if (items.length === 0) return { error: "empty" }
  if (items.length > maxAdjustmentItems) return { error: "too_many" }
  const seen = new Set<string>()
  for (const [index, item] of items.entries()) {
    if (seen.has(item.variantId)) return { error: "duplicate_variant", index }
    seen.add(item.variantId)
    const hasDelta = item.delta !== undefined
    const hasCounted = item.counted !== undefined
    if (hasDelta === hasCounted) return { error: "item_shape", index }
    if (hasCounted) {
      if (reason !== "count") return { error: "counted_needs_count", index }
      continue
    }
    const delta = item.delta as number
    if (delta === 0) return { error: "zero_delta", index }
    if (reason === "received" && delta < 0) return { error: "reason_sign", index }
    if ((reason === "damaged" || reason === "expired") && delta > 0) return { error: "reason_sign", index }
    if (reason === "count") return { error: "item_shape", index }
  }
  return null
}

/** A count item as the change it means: counted minus on hand (0 when the shelf already matches). */
export function deltaForCount(onHand: number, counted: number): number {
  return counted - onHand
}

/** Variants whose result would be below zero and that cannot be backordered. */
export function findShortages(
  items: readonly AdjustmentItem[],
  stock: ReadonlyMap<string, { onHand: number; continueSelling: boolean }>,
): { variantId: string; onHand: number }[] {
  return items.flatMap((item) => {
    const current = stock.get(item.variantId)
    if (!current || current.continueSelling) return []
    const next = item.counted ?? current.onHand + (item.delta ?? 0)
    return next < 0 ? [{ variantId: item.variantId, onHand: current.onHand }] : []
  })
}

/**
 * The two statements of one adjustment batch, over a JSON array of items (one bound parameter however many
 * rows). The ledger insert runs first and reads the stock before the update changes it:
 *  - a delta item writes `delta` and adds it to the stock, so concurrent writers add up;
 *  - a count item writes `counted - stock` and sets the stock to `counted`, so the result is the count even
 *    if something changed since it was read. A count that already matches writes nothing.
 * `variants_stock_quantity_check` aborts the whole batch when a non-backorder variant would go below zero.
 */
export function adjustmentStatements(input: { items: readonly AdjustmentItem[]; reason: ManualReason; note: string | null; actorUserId: string | null; now: string }): SQL[] {
  const json = JSON.stringify(input.items.map((item) => ({ id: item.variantId, delta: item.delta ?? null, counted: item.counted ?? null })))
  const rows = sql`(select json_extract(value, '$.id') as id, json_extract(value, '$.delta') as delta, json_extract(value, '$.counted') as counted from json_each(${json}))`
  return [
    sql`insert into stock_movements (id, variant_id, delta, reason, order_id, note, actor_user_id, created_at)
      select lower(hex(randomblob(16))), v.id, coalesce(j.delta, j.counted - v.stock_quantity), ${input.reason}, null, ${input.note}, ${input.actorUserId}, ${input.now}
      from ${rows} j join variants v on v.id = j.id
      where coalesce(j.delta, j.counted - v.stock_quantity) <> 0`,
    sql`update variants set stock_quantity = coalesce(j.counted, variants.stock_quantity + j.delta), updated_at = ${input.now}
      from ${rows} j where variants.id = j.id`,
  ]
}

/** Cost changes of a quick stock-in: the variant's cost per item (paisa) becomes the entered one. Items without a cost are left alone. */
export function stockInCostStatement(items: readonly { variantId: string; unitCost?: number | null | undefined }[], now: string): SQL {
  const json = JSON.stringify(items.flatMap((item) => (item.unitCost === undefined || item.unitCost === null ? [] : [{ id: item.variantId, cost: item.unitCost }])))
  return sql`update variants set cost_price = j.cost, updated_at = ${now}
    from (select json_extract(value, '$.id') as id, json_extract(value, '$.cost') as cost from json_each(${json})) j
    where variants.id = j.id`
}
