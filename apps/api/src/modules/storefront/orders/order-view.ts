import { z } from "@hono/zod-openapi"
import { eq, type SQL } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { orderItems, orders, variants } from "../../../database/schema"
import { sql } from "drizzle-orm"
import { CURRENCY, fromPaisa } from "../../../lib/money"
import { listPayments, orderMoney } from "../../admin/payments/ledger"

/** What a customer sees of one order: the public tracking page and the signed-in "My orders" detail share it. */
export const storefrontOrderSchema = z.object({
  orderNumber: z.string(),
  customerName: z.string(),
  customerPhone: z.string(),
  shippingAddress: z.string().nullable(),
  orderStatus: z.string(),
  paymentStatus: z.string(),
  paymentMethod: z.string(),
  currency: z.string(),
  subtotalAmount: z.number(),
  deliveryFee: z.number(),
  discountAmount: z.number(),
  discountCode: z.string().nullable(),
  paymentFee: z.number(),
  paymentMethodNameBn: z.string().nullable(),
  paymentMethodNameEn: z.string().nullable(),
  paymentMerchantNumber: z.string().nullable(),
  totalAmount: z.number(),
  placedAt: z.string(),
  items: z.array(
    z.object({
      id: z.string(),
      variantId: z.string(),
      productId: z.string(),
      productName: z.string(),
      variantTitle: z.string().nullable(),
      unitLabel: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      totalPrice: z.number(),
    }),
  ),
})
export type StorefrontOrder = z.infer<typeof storefrontOrderSchema>

/** Reads the one order `where` selects (taka), or null. The caller decides who may see it. */
export async function readStorefrontOrder(db: Db, where: SQL | undefined): Promise<StorefrontOrder | null> {
  const order = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerPhone: orders.customerPhone,
      shippingAddressSnapshot: orders.shippingAddressSnapshot,
      orderStatus: orders.orderStatus,
      deliveryFee: orders.deliveryFee,
      discountAmount: orders.discountAmount,
      paymentFee: orders.paymentFee,
      placedAt: orders.placedAt,
      discountCode: sql<string | null>`(select d.code from discounts d where d.id = orders.discount_id)`.as("discount_code"),
      ...orderMoney,
    })
    .from(orders)
    .where(where)
    .get()
  if (!order) return null

  const items = await db
    .select({
      id: orderItems.id,
      variantId: orderItems.variantId,
      productId: variants.productId,
      productName: orderItems.productName,
      variantTitle: orderItems.variantTitle,
      unitLabel: orderItems.unitLabel,
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
    })
    .from(orderItems)
    .innerJoin(variants, eq(variants.id, orderItems.variantId))
    .where(eq(orderItems.orderId, order.id))

  // The charge the order is paid with (paid, else pending, else the first): its name and number are the ones shown at order time.
  const charges = (await listPayments(db, order.id)).filter((payment) => payment.kind === "charge")
  const rank = (status: string) => (status === "paid" ? 0 : status === "pending" ? 1 : 2)
  const charge = [...charges].sort((a, b) => rank(a.status) - rank(b.status))[0]

  return {
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    shippingAddress: order.shippingAddressSnapshot,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    currency: CURRENCY,
    subtotalAmount: fromPaisa(order.subtotalAmount),
    deliveryFee: fromPaisa(order.deliveryFee),
    discountAmount: fromPaisa(order.discountAmount),
    discountCode: order.discountCode,
    paymentFee: fromPaisa(order.paymentFee),
    paymentMethodNameBn: charge?.methodNameBn ?? null,
    paymentMethodNameEn: charge?.methodNameEn ?? null,
    paymentMerchantNumber: charge?.merchantNumber ?? null,
    totalAmount: fromPaisa(order.totalAmount),
    placedAt: order.placedAt,
    items: items.map((item) => ({ ...item, unitPrice: fromPaisa(item.unitPrice), totalPrice: fromPaisa(item.quantity * item.unitPrice) })),
  }
}
