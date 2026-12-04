import { z } from "@hono/zod-openapi"
import { desc, eq, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { orderEvents, orderItems, orderReturnItems, orderReturns, orders, user, variants } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { fromPaisa, fromPaisaOrNull } from "../../../lib/money"
import { allowedTransitions } from "./status"
import { hasPendingManualChargeSql, listPayments, orderMoney, paidChargesSql, refundedSql } from "../payments/ledger"

/** What the admin order page shows of an edit, parsed from the order event's JSON note (money in taka). */
const editLineSchema = z.object({ variantId: z.string(), productName: z.string(), variantTitle: z.string().nullable(), quantity: z.number() })
export const orderEditSchema = z.object({
  type: z.literal("lines_edited"),
  before: z.object({ lines: z.array(editLineSchema), total: z.number() }),
  after: z.object({ lines: z.array(editLineSchema), total: z.number() }),
  promoRemoved: z.object({ code: z.string().nullable(), discountAmount: z.number() }).nullable(),
  note: z.string().nullable(),
})
export type OrderEdit = z.infer<typeof orderEditSchema>

/** The JSON a line edit writes as its event note (money in paisa, the way the database holds it). */
export interface EditNote {
  type: "lines_edited"
  before: { lines: { variantId: string; productName: string; variantTitle: string | null; quantity: number }[]; total: number }
  after: { lines: { variantId: string; productName: string; variantTitle: string | null; quantity: number }[]; total: number }
  promoRemoved: { code: string | null; discountAmount: number } | null
  note: string | null
}

function parseEdit(note: string | null): OrderEdit | null {
  if (!note?.startsWith("{")) return null
  try {
    const value = JSON.parse(note) as EditNote
    if (value.type !== "lines_edited") return null
    return {
      ...value,
      before: { ...value.before, total: fromPaisa(value.before.total) },
      after: { ...value.after, total: fromPaisa(value.after.total) },
      promoRemoved: value.promoRemoved ? { ...value.promoRemoved, discountAmount: fromPaisa(value.promoRemoved.discountAmount) } : null,
    }
  } catch {
    return null
  }
}

export const adminOrderSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  channel: z.string(),
  customerId: z.string().nullable(),
  customerName: z.string(),
  customerPhone: z.string(),
  customerEmail: z.string().nullable(),
  shippingAddress: z.string().nullable(),
  /** Delivery time is the zone's estimate (minutes); there are no time slots. */
  estimatedMinutes: z.number().nullable(),
  orderStatus: z.string(),
  paymentStatus: z.string(),
  paymentMethod: z.string(),
  payments: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      provider: z.string(),
      methodNameBn: z.string().nullable(),
      methodNameEn: z.string().nullable(),
      merchantNumber: z.string().nullable(),
      senderNumber: z.string().nullable(),
      transactionId: z.string().nullable(),
      amount: z.number(),
      status: z.string(),
      paidAt: z.string().nullable(),
      verifiedBy: z.string().nullable(),
      verifiedAt: z.string().nullable(),
      verifyNote: z.string().nullable(),
      createdAt: z.string(),
    }),
  ),
  subtotal: z.number(),
  deliveryFee: z.number(),
  paymentFee: z.number(),
  discountAmount: z.number(),
  totalAmount: z.number(),
  promoCode: z.string().nullable(),
  notes: z.string().nullable(),
  placedAt: z.string(),
  allowedTransitions: z.array(z.string()),
  /** Lines can be edited only while the order is pending and nothing has been paid. */
  editable: z.boolean(),
  /** Still paid and not yet refunded, in taka: what a return can refund at most. */
  refundable: z.number(),
  history: z.array(
    z.object({
      id: z.string(),
      fromStatus: z.string().nullable(),
      toStatus: z.string(),
      actorName: z.string().nullable(),
      note: z.string().nullable(),
      /** Set when the event is a line edit. */
      edit: orderEditSchema.nullable(),
      createdAt: z.string(),
    }),
  ),
  items: z.array(
    z.object({
      id: z.string(),
      variantId: z.string(),
      productName: z.string(),
      variantTitle: z.string().nullable(),
      unitLabel: z.string(),
      sku: z.string().nullable(),
      quantity: z.number(),
      unitPrice: z.number(),
      unitCost: z.number().nullable(),
      lineTotal: z.number(),
      /** Units sent back so far, by what happened to them. */
      returnedQuantity: z.number(),
      restockedQuantity: z.number(),
      damagedQuantity: z.number(),
    }),
  ),
  returns: z.array(
    z.object({
      id: z.string(),
      createdAt: z.string(),
      actorName: z.string().nullable(),
      note: z.string().nullable(),
      refundAmount: z.number(),
      refundOverrideReason: z.string().nullable(),
      items: z.array(z.object({ orderItemId: z.string(), productName: z.string(), variantTitle: z.string().nullable(), quantity: z.number(), disposition: z.enum(["restock", "damaged"]) })),
    }),
  ),
})

export async function readAdminOrder(db: Db, id: string): Promise<z.infer<typeof adminOrderSchema>> {
  const order = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      channel: orders.channel,
      customerId: orders.customerId,
      customerName: orders.customerName,
      customerPhone: orders.customerPhone,
      customerEmail: sql<string | null>`(select c.email from customers c where c.id = orders.customer_id)`.as("customer_email"),
      shippingAddressSnapshot: orders.shippingAddressSnapshot,
      estimatedMinutes: sql<number | null>`(select z.estimated_minutes from delivery_zones z where z.id = orders.delivery_zone_id)`.as("estimated_minutes"),
      orderStatus: orders.orderStatus,
      deliveryFee: orders.deliveryFee,
      paymentFee: orders.paymentFee,
      discountAmount: orders.discountAmount,
      awaitingPayment: sql<number>`${hasPendingManualChargeSql}`.mapWith(Number).as("awaiting_payment"),
      paid: paidChargesSql.mapWith(Number).as("paid"),
      refunded: refundedSql.mapWith(Number).as("refunded"),
      notes: orders.notes,
      placedAt: orders.placedAt,
      promoCode: sql<string | null>`(select d.code from discounts d where d.id = orders.discount_id)`.as("promo_code"),
      ...orderMoney,
    })
    .from(orders)
    .where(eq(orders.id, id))
    .get()
  if (!order) throw new NotFoundError("Order not found")
  const paymentRows = await listPayments(db, id)

  const returned = (disposition?: "restock" | "damaged") =>
    sql<number>`coalesce((select sum(ri.quantity) from order_return_items ri where ri.order_item_id = order_items.id ${disposition ? sql`and ri.disposition = ${disposition}` : sql``}), 0)`.mapWith(Number)
  const items = await db
    .select({
      id: orderItems.id,
      variantId: orderItems.variantId,
      productName: orderItems.productName,
      variantTitle: orderItems.variantTitle,
      unitLabel: orderItems.unitLabel,
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
      unitCost: orderItems.unitCost,
      lineTotal: sql<number>`${orderItems.quantity} * ${orderItems.unitPrice}`.mapWith(Number),
      sku: variants.sku,
      returnedQuantity: returned(),
      restockedQuantity: returned("restock"),
      damagedQuantity: returned("damaged"),
    })
    .from(orderItems)
    .leftJoin(variants, eq(variants.id, orderItems.variantId))
    .where(eq(orderItems.orderId, id))
    .orderBy(orderItems.id)

  const history = await db
    .select({
      id: orderEvents.id,
      // The status before this event is the previous event's to_status; it is not stored.
      fromStatus: sql<string | null>`lag(${orderEvents.toStatus}) over (partition by ${orderEvents.orderId} order by ${orderEvents.createdAt}, ${orderEvents}.rowid)`,
      toStatus: orderEvents.toStatus,
      actorName: user.name,
      note: orderEvents.note,
      createdAt: orderEvents.createdAt,
    })
    .from(orderEvents)
    .leftJoin(user, eq(user.id, orderEvents.actorUserId))
    .where(eq(orderEvents.orderId, id))
    .orderBy(desc(orderEvents.createdAt), desc(orderEvents.id))

  const returnRows = await db
    .select({
      id: orderReturns.id,
      createdAt: orderReturns.createdAt,
      actorName: user.name,
      note: orderReturns.note,
      refundOverrideReason: orderReturns.refundOverrideReason,
      refundAmount: sql<number>`coalesce((select sum(p.amount) from payments p where p.return_id = order_returns.id and p.kind = 'refund' and p.status = 'refunded'), 0)`.mapWith(Number),
    })
    .from(orderReturns)
    .leftJoin(user, eq(user.id, orderReturns.actorUserId))
    .where(eq(orderReturns.orderId, id))
    .orderBy(desc(orderReturns.createdAt), desc(orderReturns.id))
  const returnItemRows = await db
    .select({ returnId: orderReturnItems.returnId, orderItemId: orderReturnItems.orderItemId, quantity: orderReturnItems.quantity, disposition: orderReturnItems.disposition, productName: orderItems.productName, variantTitle: orderItems.variantTitle })
    .from(orderReturnItems)
    .innerJoin(orderItems, eq(orderItems.id, orderReturnItems.orderItemId))
    .where(sql`${orderReturnItems.returnId} in (select id from order_returns where order_id = ${id})`)

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    channel: order.channel,
    customerId: order.customerId,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    shippingAddress: order.shippingAddressSnapshot,
    estimatedMinutes: order.estimatedMinutes,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    subtotal: fromPaisa(order.subtotalAmount),
    payments: paymentRows.map((payment) => ({ ...payment, amount: fromPaisa(payment.amount) })),
    deliveryFee: fromPaisa(order.deliveryFee),
    paymentFee: fromPaisa(order.paymentFee),
    discountAmount: fromPaisa(order.discountAmount),
    totalAmount: fromPaisa(order.totalAmount),
    promoCode: order.promoCode,
    notes: order.notes,
    placedAt: order.placedAt,
    allowedTransitions: allowedTransitions(order.orderStatus, order.paymentStatus, order.awaitingPayment === 1),
    editable: order.orderStatus === "pending" && order.paid === 0,
    refundable: fromPaisa(Math.max(0, order.paid - order.refunded)),
    history: history.map((event) => ({ ...event, edit: parseEdit(event.note) })),
    items: items.map((item) => ({
      ...item,
      unitPrice: fromPaisa(item.unitPrice),
      unitCost: fromPaisaOrNull(item.unitCost),
      lineTotal: fromPaisa(item.lineTotal),
    })),
    returns: returnRows.map((row) => ({
      ...row,
      refundAmount: fromPaisa(row.refundAmount),
      items: returnItemRows.filter((item) => item.returnId === row.id).map(({ returnId: _returnId, ...item }) => item),
    })),
  }
}
