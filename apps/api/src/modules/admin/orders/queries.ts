import { count, desc, type SQL, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { orders } from "../../../database/schema"
import { anyOf, csv, offsetOf, orderFrom, searchOrders, whereExcept } from "../../../lib/list"
import { hasPendingManualChargeSql, orderTotalSql, paymentStatusSql } from "../payments/ledger"
import type { ListOrdersQuery } from "./schema"

/** One page of orders plus the counts behind the list facets, in one parallel round trip. */
export async function readOrderPage(db: Db, query: ListOrdersQuery) {
  const conditions = {
    q: searchOrders(query.q, { orderNumber: orders.orderNumber, phone: orders.customerPhone, name: orders.customerName }),
    status: anyOf(orders.orderStatus, csv(query.status)),
    payment: anyOf(paymentStatusSql, csv(query.payment)),
    awaitingPayment: anyOf(sql`case when ${hasPendingManualChargeSql} then '1' else '0' end`, csv(query.awaitingPayment)),
  }
  const counted = (column: SQL | typeof orders.orderStatus, skip: keyof typeof conditions) =>
    db
      .select({ value: sql<string>`${column}`, count: count() })
      .from(orders)
      .where(whereExcept(conditions, skip))
      .groupBy(column)
  // Table-qualified by hand: in a single-table select Drizzle renders ${col} without its table, which
  // would turn this into `order_id = id` inside order_items and always count 0.
  const itemCount = sql<number>`(select count(*) from order_items oi where oi.order_id = orders.id)`

  // The oldest pending manual charge of the order, as one JSON object (null when there is none).
  const pendingManual = sql<string | null>`(select json_object('paymentId', p.id, 'senderNumber', p.sender_number, 'methodNameBn', p.method_name_bn, 'methodNameEn', p.method_name_en, 'transactionId', p.transaction_id, 'amount', p.amount, 'createdAt', p.created_at)
    from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status = 'pending' and p.provider in (select pm.code from payment_methods pm where pm.kind = 'manual')
    order by p.created_at, p.id limit 1)`

  const [rows, [matching], [everything], status, payment, awaiting] = await Promise.all([
    db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        channel: orders.channel,
        customerName: orders.customerName,
        customerPhone: orders.customerPhone,
        shippingAddress: orders.shippingAddressSnapshot,
        orderStatus: orders.orderStatus,
        paymentStatus: paymentStatusSql.as("payment_status"),
        totalAmount: orderTotalSql.mapWith(Number).as("total_amount"),
        placedAt: orders.placedAt,
        itemCount,
        awaitingPayment: pendingManual.as("awaiting_payment"),
      })
      .from(orders)
      .where(whereExcept(conditions))
      .orderBy(
        ...orderFrom(query.sort, { placedAt: orders.placedAt, amount: orderTotalSql }, [desc(orders.placedAt)]),
      )
      .limit(query.pageSize)
      .offset(offsetOf(query.page, query.pageSize)),
    db.select({ count: count() }).from(orders).where(whereExcept(conditions)),
    db.select({ count: count() }).from(orders),
    counted(orders.orderStatus, "status"),
    counted(paymentStatusSql, "payment"),
    counted(sql`case when ${hasPendingManualChargeSql} then '1' else '0' end`, "awaitingPayment"),
  ])
  return { rows, matching, everything, status, payment, awaiting }
}
