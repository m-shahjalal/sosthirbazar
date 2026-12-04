import { sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import type { Db } from "../../../database/client"
import { type OrderPaymentStatus, orders, type PaymentMethod, payments } from "../../../database/schema"
import { BadRequestError, ConflictError } from "../../../lib/app-errors"
import { readPaymentMethod } from "./methods"
import { normalizePhone } from "../../../lib/phone"
import { normalizeTransactionId } from "./transaction-id"

/**
 * Payments are the single source of truth for money. An order has many payments rows: charges
 * (money in) and refunds (money out). Nothing about payment status, method, subtotal or total is
 * stored on `orders`; this file is the only place that knows how to derive them.
 *
 * Every fragment below refers to the `orders` table by name, so it works as a correlated subquery
 * inside any query that has `orders` in its FROM.
 *
 * Effective payment status of an order:
 *   refunded  refunds (status refunded) exist and cover everything paid
 *   paid      paid charges reach the order total (a partial refund by a return of some lines keeps it paid)
 *   failed    a charge failed and none is pending or paid
 *   pending   anything else (nothing paid yet, or only partly paid)
 *   (an order whose total is 0 and that was delivered is paid: nothing was owed)
 * Order total: subtotal - discount + delivery + payment_fee (the optional fee of a manual method).
 * Payment method: the provider of the order's first paid charge, else its first pending charge, else
 * its first charge of any status (cod when it has none).
 */

/** Sum of the line items (paisa). */
export const orderSubtotalSql = sql<number>`coalesce((select sum(oi.quantity * oi.unit_price) from order_items oi where oi.order_id = orders.id), 0)`

/** subtotal - discount + delivery + payment method fee (paisa). The only definition of an order total. */
export const orderTotalSql = sql<number>`(${orderSubtotalSql} - orders.discount_amount + orders.delivery_fee + orders.payment_fee)`

export const paidChargesSql = sql<number>`coalesce((select sum(p.amount) from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status = 'paid'), 0)`

export const refundedSql = sql<number>`coalesce((select sum(p.amount) from payments p where p.order_id = orders.id and p.kind = 'refund' and p.status = 'refunded'), 0)`

export const paymentStatusSql = sql<OrderPaymentStatus>`case
  when ${refundedSql} > 0 and ${refundedSql} >= ${paidChargesSql} then 'refunded'
  when ${paidChargesSql} > 0 and ${paidChargesSql} >= ${orderTotalSql} then 'paid'
  when ${orderTotalSql} = 0 and orders.order_status = 'delivered' then 'paid'
  when exists (select 1 from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status = 'failed')
    and not exists (select 1 from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status in ('pending', 'paid')) then 'failed'
  else 'pending'
end`

export const paymentMethodSql = sql<PaymentMethod>`coalesce((select p.provider from payments p where p.order_id = orders.id and p.kind = 'charge' order by case p.status when 'paid' then 0 when 'pending' then 1 else 2 end, p.created_at, p.id limit 1), 'cod')`

/** The same fields as plain selected columns, for queries that read one or many orders. */
export const orderMoney = {
  paymentStatus: paymentStatusSql.as("payment_status"),
  paymentMethod: paymentMethodSql.as("payment_method"),
  subtotalAmount: orderSubtotalSql.mapWith(Number).as("subtotal_amount"),
  totalAmount: orderTotalSql.mapWith(Number).as("total_amount"),
}

/** A charge that waits for the admin to check the money arrived (manual mobile banking, not cash on delivery). */
export const manualProviderSql = sql`(select pm.code from payment_methods pm where pm.kind = 'manual')`
export const hasPendingManualChargeSql = sql`exists (select 1 from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status = 'pending' and p.provider in ${manualProviderSql})`

export interface PaymentRow {
  id: string
  kind: string
  provider: string
  methodNameBn: string | null
  methodNameEn: string | null
  merchantNumber: string | null
  senderNumber: string | null
  transactionId: string | null
  amount: number
  status: string
  paidAt: string | null
  verifiedBy: string | null
  verifiedAt: string | null
  verifyNote: string | null
  createdAt: string
}

export function listPayments(db: Db, orderId: string): Promise<PaymentRow[]> {
  return db
    .select({
      id: payments.id,
      kind: payments.kind,
      provider: payments.provider,
      methodNameBn: payments.methodNameBn,
      methodNameEn: payments.methodNameEn,
      merchantNumber: payments.merchantNumberSnapshot,
      senderNumber: payments.senderNumber,
      transactionId: payments.transactionId,
      amount: payments.amount,
      status: payments.status,
      paidAt: payments.paidAt,
      verifiedBy: sql<string | null>`(select u.name from user u where u.id = ${payments.verifiedByUserId})`,
      verifiedAt: payments.verifiedAt,
      verifyNote: payments.verifyNote,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(sql`${payments.orderId} = ${orderId}`)
    .orderBy(payments.createdAt, payments.id)
}

/**
 * Statements for the moment an order is delivered: cash on delivery is collected. Makes sure a
 * charge exists, then settles every pending charge. Idempotent and gated on the order being delivered, so a lost race changes nothing; run after the order update.
 */
export function settleOnDelivery(db: Db, orderId: string, now: string): BatchItem<"sqlite">[] {
  return [
    db.insert(payments).select(
      db
        .select({
          id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
          orderId: sql<string>`orders.id`.as("order_id"),
          kind: sql<string>`'charge'`.as("kind"),
          provider: sql<string>`'cod'`.as("provider"),
          transactionId: sql<string | null>`null`.as("transaction_id"),
          methodNameBn: sql<string | null>`(select pm.name_bn from payment_methods pm where pm.code = 'cod')`.as("method_name_bn"),
          methodNameEn: sql<string | null>`(select pm.name_en from payment_methods pm where pm.code = 'cod')`.as("method_name_en"),
          merchantNumberSnapshot: sql<string | null>`null`.as("merchant_number_snapshot"),
          senderNumber: sql<string | null>`null`.as("sender_number"),
          verifiedByUserId: sql<string | null>`null`.as("verified_by_user_id"),
          verifiedAt: sql<string | null>`null`.as("verified_at"),
          verifyNote: sql<string | null>`null`.as("verify_note"),
          returnId: sql<string | null>`null`.as("return_id"),
          amount: orderTotalSql.as("amount"),
          status: sql<string>`'pending'`.as("status"),
          paidAt: sql<string | null>`null`.as("paid_at"),
          createdAt: sql<string>`${now}`.as("created_at"),
        })
        .from(orders)
        .where(
          sql`orders.id = ${orderId} and orders.order_status = 'delivered' and not exists (select 1 from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status in ('pending', 'paid'))`,
        ),
    ),
    db
      .update(payments)
      .set({ status: "paid", paidAt: sql`coalesce(paid_at, ${now})` })
      .where(sql`order_id = ${orderId} and kind = 'charge' and status = 'pending' and provider = 'cod' and (select order_status from orders where id = ${orderId}) = 'delivered'`),
  ]
}

/**
 * Statements for a refunded order: one refund row for whatever is still paid. Does nothing when
 * nothing was paid or everything is already refunded. Run after the order update.
 */
export function refundOnRefund(db: Db, orderId: string, now: string): BatchItem<"sqlite">[] {
  return [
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
          returnId: sql<string | null>`null`.as("return_id"),
          amount: sql<number>`${paidChargesSql} - ${refundedSql}`.as("amount"),
          status: sql<string>`'refunded'`.as("status"),
          paidAt: sql<string | null>`${now}`.as("paid_at"),
          createdAt: sql<string>`${now}`.as("created_at"),
        })
        .from(orders)
        .where(sql`orders.id = ${orderId} and orders.order_status = 'refunded' and ${paidChargesSql} - ${refundedSql} > 0`),
    ),
  ]
}

/** What the customer (or the admin retrying a charge) chose: a method and, for a manual one, who sent the money and the TrxID. */
export interface PaymentChoice {
  method: NonNullable<Awaited<ReturnType<typeof readPaymentMethod>>>
  senderNumber: string | null
  transactionId: string | null
}

export async function isTransactionTaken(db: Db, provider: string, transactionId: string): Promise<boolean> {
  const taken = await db
    .select({ id: payments.id })
    .from(payments)
    .where(sql`${payments.provider} = ${provider} and ${payments.transactionId} = ${transactionId}`)
    .get()
  return taken !== undefined
}

/**
 * Checks a payment choice: the method must exist and be enabled, a manual one needs a valid Bangladeshi sender
 * number and a TrxID that no other payment of that method has used. The unique index on (provider, transaction_id)
 * is the real guard against two orders racing with the same TrxID; the lookup here only gives the early, friendly 409.
 */
export async function resolvePaymentChoice(db: Db, input: { method: string; senderNumber?: string | undefined; transactionId?: string | undefined }): Promise<PaymentChoice> {
  const method = await readPaymentMethod(db, input.method)
  if (!method?.enabled) throw new BadRequestError("This payment method is not available", "PAYMENT_METHOD_UNAVAILABLE", { field: "method" })
  if (method.kind === "cod") return { method, senderNumber: null, transactionId: null }
  const senderNumber = normalizePhone(input.senderNumber ?? "")
  if (!senderNumber) throw new BadRequestError("Enter the mobile number you sent the money from, like 01712345678", "INVALID_SENDER_NUMBER", { field: "senderNumber" })
  const transactionId = normalizeTransactionId(input.transactionId ?? "")
  if (!transactionId) throw new BadRequestError("Enter the transaction ID (TrxID) from your payment message", "INVALID_TRANSACTION_ID", { field: "transactionId" })
  if (await isTransactionTaken(db, method.code, transactionId)) throw duplicateTransaction()
  return { method, senderNumber, transactionId }
}

export const duplicateTransaction = () =>
  new ConflictError("This transaction ID was already used. Check it, or contact the store.", "DUPLICATE_TRANSACTION", { field: "transactionId" })
