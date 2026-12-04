import type { D1Database } from "@cloudflare/workers-types"
import { and, eq, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import { createDb, type Db } from "../../../database/client"
import { rawBatchItem } from "../../../database/raw-batch"
import { deliveryZones, discounts, orderEvents, orderItems, orders, paymentMethodSettings, payments, products, units, variants } from "../../../database/schema"
import { AppError, BadRequestError, ConflictError, NotFoundError } from "../../../lib/app-errors"
import { discountEffect } from "../discounts/evaluate"
import type { EditNote } from "./detail"
import { paymentFee } from "../payments/fee"
import { paidChargesSql } from "../payments/ledger"
import { nowIso } from "../../../lib/time"
import { formatUnitLabel } from "../../storefront/catalog/units"
import { loadVariantTitles } from "../products/variants"

export interface EditInput {
  orderId: string
  /** The wanted lines. A variant with quantity 0 (or left out) is removed; at least one line must stay. */
  items: { variantId: string; quantity: number }[]
  /** The admin agrees to drop a promo code the edited order no longer qualifies for. */
  removePromo: boolean
  note: string | null
  actorUserId: string | null
}

export type PromoProblem = "min_order"

/** The promo of a pending order after its lines changed: still applies (with its new amount), or no longer qualifies. */
export function recheckPromo(
  discount: { type: "percentage" | "fixed" | "free_delivery"; value: number; maxDiscountAmount: number | null; minOrderAmount: number },
  subtotal: number,
): { valid: true; discountAmount: number; freeDelivery: boolean } | { valid: false; reason: PromoProblem } {
  if (subtotal < discount.minOrderAmount) return { valid: false, reason: "min_order" }
  return { valid: true, ...discountEffect(discount, subtotal) }
}

/**
 * Edits the lines of a pending order in one D1 batch: quantities, removed lines and added variants, with stock
 * taken or released through the ledger, the promo re-checked, the delivery fee repriced from the zone, the payment
 * fee recomputed, the pending charge moved to the new total, and an order event with the before and after.
 * Prices of kept lines never change (no price override); an added line takes the variant's current price and cost.
 * Every statement is gated on the order still being pending and untouched since it was read.
 */
export async function editOrderLines(d1: D1Database, input: EditInput) {
  const db = createDb(d1)
  const order = await db.select().from(orders).where(eq(orders.id, input.orderId)).get()
  if (!order) throw new NotFoundError("Order not found")
  if (order.orderStatus !== "pending") throw new ConflictError("Lines can only be edited while the order is pending", "ORDER_NOT_EDITABLE", { orderStatus: order.orderStatus })
  const paid = await db.select({ paid: paidChargesSql.mapWith(Number) }).from(orders).where(eq(orders.id, input.orderId)).get()
  if ((paid?.paid ?? 0) > 0) throw new ConflictError("A payment was already received for this order. Refund it before changing the lines.", "PAYMENT_ALREADY_PAID")

  const wanted = new Map<string, number>()
  for (const item of input.items) wanted.set(item.variantId, (wanted.get(item.variantId) ?? 0) + item.quantity)
  for (const [variantId, quantity] of wanted) if (quantity <= 0) wanted.delete(variantId)
  if (wanted.size === 0) throw new BadRequestError("An order needs at least one line. Cancel the order instead.", "NO_LINES")

  const current = await db.select().from(orderItems).where(eq(orderItems.orderId, input.orderId))
  const currentByVariant = new Map(current.map((line) => [line.variantId, line]))
  const added = [...wanted.keys()].filter((variantId) => !currentByVariant.has(variantId))

  const found = added.length
    ? await db
        .select({
          id: variants.id,
          productName: products.name,
          price: variants.price,
          costPrice: variants.costPrice,
          unitQuantity: variants.unitQuantity,
          symbolBn: units.symbolBn,
          symbolEn: units.symbolEn,
        })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .innerJoin(units, eq(units.id, variants.unitId))
        .where(and(sql`${variants.id} in (select value from json_each(${JSON.stringify(added)}))`, eq(variants.status, "active"), eq(products.status, "active")))
    : []
  const foundById = new Map(found.map((variant) => [variant.id, variant]))
  const titles = await loadVariantTitles(db, [...wanted.keys()])
  for (const variantId of added) if (!foundById.has(variantId)) throw new BadRequestError(`Item ${variantId} is unavailable`, "VARIANT_UNAVAILABLE", { variantId })

  // Units taken (+) or released (-) per variant.
  const changes = new Map<string, number>()
  for (const variantId of new Set([...wanted.keys(), ...currentByVariant.keys()])) {
    const delta = (wanted.get(variantId) ?? 0) - (currentByVariant.get(variantId)?.quantity ?? 0)
    if (delta !== 0) changes.set(variantId, delta)
  }
  if (changes.size === 0) throw new BadRequestError("Nothing changed", "NO_CHANGES")

  // Early, friendly stock check (the database CHECK is the real guard).
  const taking = [...changes].filter(([, delta]) => delta > 0).map(([variantId]) => variantId)
  if (taking.length) {
    const stock = await db
      .select({ id: variants.id, stockQuantity: variants.stockQuantity, continueSelling: variants.continueSelling })
      .from(variants)
      .where(sql`${variants.id} in (select value from json_each(${JSON.stringify(taking)}))`)
    for (const row of stock) {
      const delta = changes.get(row.id) ?? 0
      if (!row.continueSelling && row.stockQuantity < delta) {
        const line = currentByVariant.get(row.id)
        const name = line ? line.productName : (foundById.get(row.id)?.productName ?? row.id)
        const title = titles.get(row.id)?.en
        throw new ConflictError(`Insufficient stock for ${title ? `${name} - ${title}` : name}`, "OUT_OF_STOCK", { variantId: row.id })
      }
    }
  }

  const lineOf = (variantId: string) => {
    const existing = currentByVariant.get(variantId)
    if (existing) return { variantId, productName: existing.productName, variantTitle: existing.variantTitle, quantity: wanted.get(variantId) ?? 0, unitPrice: existing.unitPrice }
    const variant = foundById.get(variantId)!
    return { variantId, productName: variant.productName, variantTitle: titles.get(variantId)?.bn || null, quantity: wanted.get(variantId) ?? 0, unitPrice: variant.price }
  }
  const afterLines = [...wanted.keys()].map(lineOf)
  const subtotal = afterLines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  const oldSubtotal = current.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)

  // The promo: re-checked against the new subtotal. Losing it needs the admin's confirmation.
  let discountId = order.discountId
  let discountAmount = order.discountAmount
  let freeDelivery = false
  let promoRemoved: EditNote["promoRemoved"] = null
  if (order.discountId) {
    const discount = await db.select().from(discounts).where(eq(discounts.id, order.discountId)).get()
    const check = discount ? recheckPromo(discount, subtotal) : ({ valid: false, reason: "min_order" } as const)
    if (check.valid) {
      discountAmount = check.discountAmount
      freeDelivery = check.freeDelivery
    } else {
      if (!input.removePromo) {
        throw new AppError("The promo code no longer applies to this order", 409, "PROMO_INVALID", {
          reason: check.reason,
          promoCode: discount?.code ?? null,
          minOrderAmount: (discount?.minOrderAmount ?? 0) / 100,
          discountAmount: order.discountAmount / 100,
        })
      }
      promoRemoved = { code: discount?.code ?? null, discountAmount: order.discountAmount }
      discountId = null
      discountAmount = 0
    }
  }

  // Delivery repriced from the zone as it is now (free over the threshold on the subtotal before the promo, or by a free-delivery code).
  const zone = order.deliveryZoneId ? await db.select().from(deliveryZones).where(eq(deliveryZones.id, order.deliveryZoneId)).get() : undefined
  const deliveryFee = zone ? (freeDelivery || subtotal >= zone.freeDeliveryThreshold ? 0 : zone.deliveryFee) : order.deliveryFee
  const payableBeforeFee = subtotal - discountAmount + deliveryFee

  // The payment fee of a manual method follows the new base (only when the order carries one).
  let methodFee = order.paymentFee
  if (order.paymentFee > 0) {
    const charge = await db
      .select({ provider: payments.provider })
      .from(payments)
      .where(and(eq(payments.orderId, order.id), eq(payments.kind, "charge"), eq(payments.status, "pending")))
      .get()
    const method = charge ? await db.select().from(paymentMethodSettings).where(eq(paymentMethodSettings.code, charge.provider)).get() : undefined
    if (method && method.kind === "manual") methodFee = paymentFee(payableBeforeFee, method.feeType, method.feeValue)
  }
  const total = payableBeforeFee + methodFee

  const now = nowIso()
  const actor = input.actorUserId
  const id = order.id
  // The order is pending and still as read: any other change to it moves updated_at or the status.
  const still = sql`exists (select 1 from orders where id = ${id} and order_status = 'pending' and updated_at = ${order.updatedAt})`
  const stockRows = JSON.stringify([...changes].map(([variantId, delta]) => ({ id: variantId, d: delta })))
  const keptChanged = JSON.stringify(afterLines.filter((line) => currentByVariant.has(line.variantId)).map((line) => ({ id: line.variantId, q: line.quantity })))
  const removed = [...currentByVariant.keys()].filter((variantId) => !wanted.has(variantId))
  const newLines = JSON.stringify(
    added.map((variantId) => {
      const variant = foundById.get(variantId)!
      return {
        id: crypto.randomUUID(),
        variantId,
        productName: variant.productName,
        variantTitle: titles.get(variantId)?.bn || null,
        unitLabel: formatUnitLabel(variant.unitQuantity, variant, "bn"),
        quantity: wanted.get(variantId),
        unitPrice: variant.price,
        unitCost: variant.costPrice,
      }
    }),
  )
  const summarize = (lines: { variantId: string; productName: string; variantTitle: string | null; quantity: number }[]) =>
    lines.map(({ variantId, productName, variantTitle, quantity }) => ({ variantId, productName, variantTitle, quantity }))
  const note: EditNote = {
    type: "lines_edited",
    before: { lines: summarize(current), total: oldSubtotal - order.discountAmount + order.deliveryFee + order.paymentFee },
    after: { lines: summarize(afterLines), total },
    promoRemoved,
    note: input.note,
  }

  const statements: [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]] = [
    // Ledger first: it reads nothing the later statements change. Extra units are an "order" row, released units a "cancel" row.
    rawBatchItem(d1, sql`insert into stock_movements (id, variant_id, delta, reason, order_id, actor_user_id, created_at)
      select lower(hex(randomblob(16))), json_extract(value, '$.id'), -json_extract(value, '$.d'), case when json_extract(value, '$.d') > 0 then 'order' else 'cancel' end, ${id}, ${actor}, ${now}
      from json_each(${stockRows}) where ${still}`),
    rawBatchItem(d1, sql`update variants set stock_quantity = stock_quantity - (select json_extract(j.value, '$.d') from json_each(${stockRows}) j where json_extract(j.value, '$.id') = variants.id), updated_at = ${now}
      where id in (select json_extract(value, '$.id') from json_each(${stockRows})) and ${still}`),
    ...(removed.length ? [rawBatchItem(d1, sql`delete from order_items where order_id = ${id} and variant_id in (select value from json_each(${JSON.stringify(removed)})) and ${still}`)] : []),
    rawBatchItem(d1, sql`update order_items set quantity = (select json_extract(j.value, '$.q') from json_each(${keptChanged}) j where json_extract(j.value, '$.id') = order_items.variant_id)
      where order_id = ${id} and variant_id in (select json_extract(value, '$.id') from json_each(${keptChanged})) and ${still}`),
    ...(added.length
      ? [
          rawBatchItem(d1, sql`insert into order_items (id, order_id, variant_id, product_name, variant_title, unit_label, quantity, unit_price, unit_cost)
            select json_extract(value, '$.id'), ${id}, json_extract(value, '$.variantId'), json_extract(value, '$.productName'), json_extract(value, '$.variantTitle'), json_extract(value, '$.unitLabel'),
              json_extract(value, '$.quantity'), json_extract(value, '$.unitPrice'), json_extract(value, '$.unitCost') from json_each(${newLines}) where ${still}`),
        ]
      : []),
    // The charge that waits for the money now expects the new total.
    db.update(payments).set({ amount: total }).where(sql`order_id = ${id} and kind = 'charge' and status = 'pending' and ${still}`),
    db.insert(orderEvents).select(
      db
        .select({
          id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
          orderId: sql<string>`orders.id`.as("order_id"),
          toStatus: sql<string>`'pending'`.as("to_status"),
          actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
          note: sql<string>`${JSON.stringify(note)}`.as("note"),
          createdAt: sql<string>`${now}`.as("created_at"),
        })
        .from(orders)
        .where(sql`orders.id = ${id} and orders.order_status = 'pending' and orders.updated_at = ${order.updatedAt}`),
    ),
    // Last, so the gates above still see the old updated_at.
    db
      .update(orders)
      .set({ discountId, discountAmount, deliveryFee, paymentFee: methodFee, updatedAt: now })
      .where(and(eq(orders.id, id), eq(orders.orderStatus, "pending"), eq(orders.updatedAt, order.updatedAt)))
      .returning({ id: orders.id }),
  ]
  let results: unknown[]
  try {
    results = (await db.batch(statements)) as unknown[]
  } catch (error) {
    // The stock CHECK fired: somebody took the units first.
    const short = await findShortage(db, taking, changes)
    if (short) throw new ConflictError("Some items just sold out. Please review the lines.", "OUT_OF_STOCK", { variantId: short })
    throw error
  }
  if ((results[results.length - 1] as { id: string }[]).length === 0) throw new ConflictError("The order changed while you were editing it. Reload and try again.", "ORDER_CHANGED")
  return { promoRemoved: promoRemoved !== null }
}

async function findShortage(db: Db, variantIds: string[], changes: Map<string, number>): Promise<string | null> {
  if (variantIds.length === 0) return null
  const stock = await db
    .select({ id: variants.id, stockQuantity: variants.stockQuantity, continueSelling: variants.continueSelling })
    .from(variants)
    .where(sql`${variants.id} in (select value from json_each(${JSON.stringify(variantIds)}))`)
  return stock.find((row) => !row.continueSelling && row.stockQuantity < (changes.get(row.id) ?? 0))?.id ?? null
}
