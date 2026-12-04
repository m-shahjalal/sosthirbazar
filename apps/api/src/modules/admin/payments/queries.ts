import { eq, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { orders, } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { listPayments, orderTotalSql } from "./ledger"
import { fromPaisa } from "../../../lib/money"

/** Charges that are pending or paid: while one exists the order is not waiting for another payment attempt. */
export const hasLiveChargeSql = (orderId: string) =>
  sql`exists (select 1 from payments p where p.order_id = ${orderId} and p.kind = 'charge' and p.status in ('pending', 'paid'))`

/** The latest charge of the order (by time, then insertion), as a status or a provider. */
export const latestCharge = (column: "status" | "provider") =>
  sql.raw(`(select p.${column} from payments p where p.order_id = orders.id and p.kind = 'charge' order by p.created_at desc, p.rowid desc limit 1)`)

export const eventNote = (key: string, note?: string | undefined) => (note ? `${key} | ${note}` : key)

export async function snapshot(db: ReturnType<typeof createDb>, orderId: string) {
  const order = await db
    .select({ paymentFee: orders.paymentFee, totalAmount: orderTotalSql.mapWith(Number).as("total_amount") })
    .from(orders)
    .where(eq(orders.id, orderId))
    .get()
  if (!order) throw new NotFoundError("Order not found")
  const rows = await listPayments(db, orderId)
  return { paymentFee: fromPaisa(order.paymentFee), totalAmount: fromPaisa(order.totalAmount), payments: rows.map((row) => ({ ...row, amount: fromPaisa(row.amount) })) }
}
