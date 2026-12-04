import type { D1Database } from "@cloudflare/workers-types"
import { eq, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import { createDb } from "../../../database/client"
import { rawBatchItem } from "../../../database/raw-batch"
import { orderItems, orderReturns, orders, payments, type ReturnDisposition } from "../../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../../lib/app-errors"
import { paidChargesSql, refundedSql } from "../payments/ledger"
import { checkReturn, suggestRefund } from "./return-money"
import { nowIso } from "../../../lib/time"

export interface ReturnInput {
  orderId: string
  note: string | null
  items: { orderItemId: string; quantity: number; disposition: ReturnDisposition }[]
  /** Paisa. Optional override of the suggested refund; needs a reason. */
  refundAmount: number | undefined
  refundOverrideReason: string | null
  actorUserId: string | null
}

/**
 * Records a return of delivered goods in one D1 batch: the return and its lines, stock back on the shelf (ledger
 * reason "refund") for the lines marked restock and nothing for the damaged ones, and a refund payment for the
 * returned value. The refund is the suggestion (price less the line's discount share, plus the delivery and payment
 * fee when the whole order has come back) unless the admin overrides it with a reason; it never exceeds what is still
 * paid. An order that never collected money (nothing paid) gets the stock disposition only.
 */
export async function recordReturn(d1: D1Database, input: ReturnInput): Promise<{ returnId: string; refundAmount: number; suggestedRefund: number; wholeOrder: boolean }> {
  const db = createDb(d1)
  const order = await db
    .select({
      id: orders.id,
      orderStatus: orders.orderStatus,
      discountAmount: orders.discountAmount,
      deliveryFee: orders.deliveryFee,
      paymentFee: orders.paymentFee,
      paid: paidChargesSql.mapWith(Number).as("paid"),
      refunded: refundedSql.mapWith(Number).as("refunded"),
      returnCount: sql<number>`(select count(*) from order_returns r where r.order_id = orders.id)`.mapWith(Number).as("return_count"),
    })
    .from(orders)
    .where(eq(orders.id, input.orderId))
    .get()
  if (!order) throw new NotFoundError("Order not found")
  if (order.orderStatus !== "delivered") throw new ConflictError("Only a delivered order can have a return", "NOT_DELIVERED", { orderStatus: order.orderStatus })

  const lines = await db.select().from(orderItems).where(eq(orderItems.orderId, input.orderId))
  const returnedRows = await db
    .select({ id: sql<string>`order_item_id`, quantity: sql<number>`sum(quantity)`.mapWith(Number) })
    .from(sql`order_return_items`)
    .where(sql`order_item_id in (select id from order_items where order_id = ${input.orderId})`)
    .groupBy(sql`order_item_id`)
  const returnedBefore = new Map(returnedRows.map((row) => [row.id, row.quantity]))
  const sold = lines.map((line) => ({ id: line.id, quantity: line.quantity, unitPrice: line.unitPrice }))
  const picked = input.items.map((item) => ({ id: item.orderItemId, quantity: item.quantity }))
  const problem = checkReturn(sold, returnedBefore, picked)
  if (problem) {
    if (problem.error === "too_many") throw new ConflictError("Cannot return more than was sold and not yet returned", "RETURN_EXCEEDS_SOLD", { orderItemId: problem.id })
    throw new BadRequestError(`Invalid return (${problem.error})`, "INVALID_RETURN", { orderItemId: problem.id ?? null })
  }

  const suggestion = suggestRefund({ lines: sold, discountAmount: order.discountAmount, deliveryFee: order.deliveryFee, paymentFee: order.paymentFee, returnedBefore, returning: picked })
  const refundable = Math.max(0, order.paid - order.refunded)
  const suggested = Math.min(suggestion.suggested, refundable)
  let refund = suggested
  let overrideReason: string | null = null
  if (input.refundAmount !== undefined && input.refundAmount !== suggested) {
    if (!input.refundOverrideReason?.trim()) throw new BadRequestError("Give a reason when changing the refund amount", "REFUND_REASON_REQUIRED")
    if (input.refundAmount > refundable) throw new BadRequestError("The refund cannot exceed what is still paid for this order", "REFUND_TOO_HIGH", { refundable: refundable / 100 })
    refund = input.refundAmount
    overrideReason = input.refundOverrideReason.trim()
  }

  const now = nowIso()
  const returnId = crypto.randomUUID()
  const orderId = input.orderId
  // Delivered and with the same number of returns as read: another return in between changes the refund, so this one steps aside.
  const still = sql`exists (select 1 from orders where id = ${orderId} and order_status = 'delivered' and (select count(*) from order_returns where order_id = ${orderId}) = ${order.returnCount})`
  const returned = sql`exists (select 1 from order_returns where id = ${returnId})`
  const rows = JSON.stringify(input.items.map((item) => ({ itemId: item.orderItemId, q: item.quantity, d: item.disposition })))

  const statements: [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]] = [
    db
      .insert(orderReturns)
      .select(
        db
          .select({
            id: sql<string>`${returnId}`.as("id"),
            orderId: sql<string>`orders.id`.as("order_id"),
            actorUserId: sql<string | null>`${input.actorUserId}`.as("actor_user_id"),
            note: sql<string | null>`${input.note}`.as("note"),
            refundOverrideReason: sql<string | null>`${overrideReason}`.as("refund_override_reason"),
            createdAt: sql<string>`${now}`.as("created_at"),
          })
          .from(orders)
          .where(sql`orders.id = ${orderId} and ${still}`),
      )
      .returning({ id: orderReturns.id }),
    rawBatchItem(d1, sql`insert into order_return_items (id, return_id, order_item_id, quantity, disposition)
      select lower(hex(randomblob(16))), ${returnId}, json_extract(value, '$.itemId'), json_extract(value, '$.q'), json_extract(value, '$.d') from json_each(${rows}) where ${returned}`),
    // Restocked units go back on the shelf through the ledger; damaged units are written off (no stock change).
    rawBatchItem(d1, sql`insert into stock_movements (id, variant_id, delta, reason, order_id, actor_user_id, created_at)
      select lower(hex(randomblob(16))), oi.variant_id, sum(json_extract(j.value, '$.q')), 'refund', ${orderId}, ${input.actorUserId}, ${now}
      from json_each(${rows}) j join order_items oi on oi.id = json_extract(j.value, '$.itemId')
      where json_extract(j.value, '$.d') = 'restock' and ${returned} group by oi.variant_id`),
    rawBatchItem(d1, sql`update variants set stock_quantity = stock_quantity + (select sum(json_extract(j.value, '$.q')) from json_each(${rows}) j join order_items oi on oi.id = json_extract(j.value, '$.itemId')
        where json_extract(j.value, '$.d') = 'restock' and oi.variant_id = variants.id), updated_at = ${now}
      where id in (select oi.variant_id from json_each(${rows}) j join order_items oi on oi.id = json_extract(j.value, '$.itemId') where json_extract(j.value, '$.d') = 'restock') and ${returned}`),
    ...(refund > 0
      ? [
          db.insert(payments).select(
            db
              .select({
                id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
                orderId: sql<string>`orders.id`.as("order_id"),
                kind: sql<string>`'refund'`.as("kind"),
                provider: sql<string>`coalesce((select p.provider from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status = 'paid' order by p.created_at, p.id limit 1), 'cod')`.as("provider"),
                transactionId: sql<string | null>`null`.as("transaction_id"),
                methodNameBn: sql<string | null>`null`.as("method_name_bn"),
                methodNameEn: sql<string | null>`null`.as("method_name_en"),
                merchantNumberSnapshot: sql<string | null>`null`.as("merchant_number_snapshot"),
                senderNumber: sql<string | null>`null`.as("sender_number"),
                verifiedByUserId: sql<string | null>`null`.as("verified_by_user_id"),
                verifiedAt: sql<string | null>`null`.as("verified_at"),
                verifyNote: sql<string | null>`null`.as("verify_note"),
                returnId: sql<string | null>`${returnId}`.as("return_id"),
                amount: sql<number>`${refund}`.as("amount"),
                status: sql<string>`'refunded'`.as("status"),
                paidAt: sql<string | null>`${now}`.as("paid_at"),
                createdAt: sql<string>`${now}`.as("created_at"),
              })
              .from(orders)
              .where(sql`orders.id = ${orderId} and ${returned}`),
          ),
        ]
      : []),
  ]
  let results: unknown[]
  try {
    results = (await db.batch(statements)) as unknown[]
  } catch (error) {
    if (/returned quantity exceeds/.test(`${(error as Error).message} ${String((error as { cause?: unknown }).cause ?? "")}`)) throw new ConflictError("Cannot return more than was sold and not yet returned", "RETURN_EXCEEDS_SOLD")
    throw error
  }
  if ((results[0] as { id: string }[]).length === 0) throw new ConflictError("The order changed while you were recording the return. Reload and try again.", "ORDER_CHANGED")
  return { returnId, refundAmount: refund, suggestedRefund: suggested, wholeOrder: suggestion.wholeOrder }
}
