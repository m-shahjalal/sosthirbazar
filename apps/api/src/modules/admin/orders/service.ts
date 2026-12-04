import { and, eq, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import type { Db } from "../../../database/client"
import { orderEvents, orderItems, orders, type OrderStatus, payments, stockMovements, variants } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { toCounts } from "../../../lib/list"
import { fromPaisa } from "../../../lib/money"
import { nowIso } from "../../../lib/time"
import { hasPendingManualChargeSql, paymentStatusSql, refundOnRefund, settleOnDelivery } from "../payments/ledger"
import { readOrderPage } from "./queries"
import type { ListOrdersQuery } from "./schema"
import { allowedTransitions, restocks } from "./status"

export async function listAdminOrders(db: Db, query: ListOrdersQuery) {
  const { rows, matching, everything, status, payment, awaiting } = await readOrderPage(db, query)
  return {
    orders: rows.map(({ awaitingPayment, ...row }) => {
      const waiting = awaitingPayment ? (JSON.parse(awaitingPayment) as { paymentId: string; senderNumber: string | null; methodNameBn: string | null; methodNameEn: string | null; transactionId: string | null; amount: number; createdAt: string }) : null
      return {
        ...row,
        totalAmount: fromPaisa(row.totalAmount),
        awaitingPayment: waiting ? { ...waiting, amount: fromPaisa(waiting.amount) } : null,
        allowedTransitions: allowedTransitions(row.orderStatus, row.paymentStatus, waiting !== null),
      }
    }),
    total: matching?.count ?? 0,
    all: everything?.count ?? 0,
    facets: { status: toCounts(status), payment: toCounts(payment), awaitingPayment: toCounts(awaiting) },
  }
}

export type StatusChangeResult =
  | { kind: "ok"; id: string; orderStatus: OrderStatus; allowedTransitions: string[] }
  | { kind: "invalid"; from: string; to: string; allowed: string[] }
  | { kind: "payment_blocked"; from: string; failed: boolean }

/**
 * Moves an order to a new status in one D1 batch, gated on the order still being in its current status so two concurrent
 * transitions cannot both apply. A manual payment must be verified before confirming and a failed one must be switched to cash
 * on delivery (or the order cancelled): those have their own result kinds, checked before the generic transition rule.
 */
export async function changeOrderStatus(db: Db, input: { id: string; orderStatus: OrderStatus; note: string | undefined; actor: string | null }): Promise<StatusChangeResult> {
  const { id, orderStatus, note, actor } = input
  const existing = await db
    .select({
      orderStatus: orders.orderStatus,
      paymentStatus: paymentStatusSql.as("payment_status"),
      awaitingPayment: sql<number>`${hasPendingManualChargeSql}`.mapWith(Number).as("awaiting_payment"),
    })
    .from(orders)
    .where(eq(orders.id, id))
    .get()
  if (!existing) throw new NotFoundError("Order not found")

  const from = existing.orderStatus
  // A manual payment must be verified before the order is confirmed, and a failed one must be switched to cash
  // on delivery (or the order cancelled): these have their own codes, so they are checked before the generic transition rule.
  if (orderStatus === "confirmed" && from === "pending") {
    if (existing.awaitingPayment) return { kind: "payment_blocked", from, failed: false }
    if (existing.paymentStatus === "failed") return { kind: "payment_blocked", from, failed: true }
  }
  const allowed = allowedTransitions(from, existing.paymentStatus)
  if (!allowed.includes(orderStatus)) return { kind: "invalid", from, to: orderStatus, allowed }

  const now = nowIso()
      const reason = orderStatus === "refunded" ? "refund" : "cancel"
  // Every statement below runs in one D1 transaction and is gated on the order still being in
  // `from`, so of two concurrent transitions only the first applies and nothing of the second does.
  const still = sql`exists (select 1 from orders where id = ${id} and order_status = ${from})`
  // Payments are the source of truth for money. Delivery collects cash on delivery; a refund pays
  // back whatever is still paid. Both are idempotent and run after the order update.
  // A cancelled order no longer waits for its manual payment: the pending charge is cancelled with it.
  const afterUpdate: BatchItem<"sqlite">[] =
    orderStatus === "delivered"
      ? settleOnDelivery(db, id, now)
      : orderStatus === "refunded"
        ? refundOnRefund(db, id, now)
        : orderStatus === "cancelled"
          ? [
              db
                .update(payments)
                .set({ status: "cancelled" })
                .where(sql`order_id = ${id} and kind = 'charge' and status = 'pending' and provider in (select code from payment_methods where kind = 'manual') and (select order_status from orders where id = ${id}) = 'cancelled'`),
            ]
          : []
  const statements: BatchItem<"sqlite">[] = [
    ...(restocks(from, orderStatus)
      ? [
          db.insert(stockMovements).select(
            db
              .select({
                id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
                variantId: sql<string>`variant_id`.as("variant_id"),
                // Units already sent back through a return are not restocked twice (damaged ones never return to the shelf).
                delta: sql<number>`sum(quantity - coalesce((select sum(r.quantity) from order_return_items r where r.order_item_id = order_items.id), 0))`.as("delta"),
                reason: sql<string>`${reason}`.as("reason"),
                orderId: sql<string>`${id}`.as("order_id"),
                note: sql<string | null>`null`.as("note"),
                actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
                createdAt: sql<string>`${now}`.as("created_at"),
              })
              .from(orderItems)
              .where(sql`order_id = ${id} and ${still}`)
              .groupBy(sql`variant_id`)
              .having(sql`sum(quantity - coalesce((select sum(r.quantity) from order_return_items r where r.order_item_id = order_items.id), 0)) > 0`),
          ),
          db
            .update(variants)
            .set({
              stockQuantity: sql`stock_quantity + (select sum(quantity - coalesce((select sum(r.quantity) from order_return_items r where r.order_item_id = order_items.id), 0)) from order_items where order_id = ${id} and variant_id = variants.id)`,
              updatedAt: now,
            })
            .where(sql`id in (select variant_id from order_items where order_id = ${id}) and ${still}`),
        ]
      : []),
    db.insert(orderEvents).select(
      db
        .select({
          id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
          orderId: sql<string>`orders.id`.as("order_id"),
          toStatus: sql<string>`${orderStatus}`.as("to_status"),
          actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
          note: sql<string | null>`${note ?? null}`.as("note"),
          createdAt: sql<string>`${now}`.as("created_at"),
        })
        .from(orders)
        .where(sql`orders.id = ${id} and orders.order_status = ${from}`),
    ),
    db
      .update(orders)
      .set({ orderStatus, updatedAt: now })
      .where(and(eq(orders.id, id), eq(orders.orderStatus, from)))
      .returning({ id: orders.id }),
    ...afterUpdate,
  ]
  const orderUpdateIndex = statements.length - afterUpdate.length - 1
  let results: unknown[]
  try {
    results = (await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])) as unknown[]
  } catch (error) {
    // The trigger order_events_confirm_requires_payment fired: a manual payment was added after the check above.
    const waiting = orderStatus === "confirmed" && (await db.select({ waiting: sql<number>`${hasPendingManualChargeSql}`.mapWith(Number) }).from(orders).where(eq(orders.id, id)).get())?.waiting
    if (waiting) return { kind: "payment_blocked", from, failed: false }
    throw error
  }
  const changed = (results[orderUpdateIndex] as { id: string }[]).length > 0
  if (!changed) {
    const latest = await db
      .select({ orderStatus: orders.orderStatus, paymentStatus: paymentStatusSql.as("payment_status") })
      .from(orders)
      .where(eq(orders.id, id))
      .get()
    const current = latest?.orderStatus ?? from
    return { kind: "invalid", from: current, to: orderStatus, allowed: allowedTransitions(current, latest?.paymentStatus ?? "pending") }
  }

  return { kind: "ok", id, orderStatus, allowedTransitions: allowedTransitions(orderStatus, orderStatus === "delivered" ? "paid" : existing.paymentStatus) }
}
