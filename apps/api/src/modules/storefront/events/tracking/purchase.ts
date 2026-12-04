import { asc, eq } from "drizzle-orm"

import type { Db } from "../../../../database/client"
import { customers, orderItems, variants } from "../../../../database/schema"
import { fromPaisa } from "../../../../lib/money"
import { normalizePhone } from "../../../../lib/phone"
import { readTracking } from "../../../admin/settings/store"
import type { Bindings } from "../../../../lib/types"
import { dispatchServerEvent } from "./dispatch"
import type { TrackingContext } from "./schema"
import type { ServerEvent } from "./types"

/**
 * The server-side Purchase of a placed order: the authoritative total and lines from the database, the customer's
 * phone, name and id (hashed by the sender), and the page and cookies the browser sent with the order. The event id is the order
 * number, the same id the browser pixel uses, so Meta and TikTok count the purchase once.
 */
export async function trackPlacedOrder(input: {
  env: Bindings
  db: Db
  order: { id: string; orderNumber: string; totalAmount: number }
  customer: { phone: string; name: string }
  context: TrackingContext | undefined
  clientIp: string | undefined
  userAgent: string | undefined
  requestId?: string | undefined
}): Promise<void> {
  const { env, db, order, customer, context } = input
  try {
    const tracking = await readTracking(db)
    const known = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, normalizePhone(customer.phone) ?? customer.phone)).get()
    const lines = await db
      .select({ productId: variants.productId, productName: orderItems.productName, variantTitle: orderItems.variantTitle, quantity: orderItems.quantity, unitPrice: orderItems.unitPrice })
      .from(orderItems)
      .innerJoin(variants, eq(variants.id, orderItems.variantId))
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id))
    const event: ServerEvent = {
      name: "Purchase",
      eventId: order.orderNumber,
      orderId: order.orderNumber,
      currency: "BDT",
      value: fromPaisa(order.totalAmount),
      items: lines.map((line) => ({ id: line.productId, name: line.productName, ...(line.variantTitle ? { variant: line.variantTitle } : {}), price: fromPaisa(line.unitPrice), quantity: line.quantity })),
      context: context ?? {},
      clientIp: input.clientIp,
      userAgent: context?.userAgent ?? input.userAgent,
      identity: { phone: customer.phone, name: customer.name, externalId: known?.id ?? customer.phone },
    }
    await dispatchServerEvent({ env, tracking, consent: context?.consent ?? false, event, requestId: input.requestId })
  } catch (error) {
    // tracking must never fail an order
    console.warn("[meta-capi] purchase tracking failed", JSON.stringify({ requestId: input.requestId, orderNumber: order.orderNumber, error: error instanceof Error ? error.message : String(error) }))
  }
}
