import { OpenAPIHono } from "@hono/zod-openapi"
import { eq } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { customers } from "../../../database/schema"
import { BadRequestError } from "../../../lib/app-errors"
import { idempotencyKeyPattern } from "../../../lib/idempotency"
import { toPaisa } from "../../../lib/money"
import { readAdminOrder } from "./detail"
import { editOrderLines } from "./edit-lines"
import { recordReturn } from "./record-return"
import { placeOrder } from "../../storefront/checkout/service"
import type { AppEnv } from "../../../lib/types"
import { toTaka } from "../reports/profit-routes"
import { createPhoneOrderRoute, editLinesRoute, returnRoute } from "./edit-schema"

export const orderEditRoutes = new OpenAPIHono<AppEnv>()
  .openapi(createPhoneOrderRoute, async (c) => {
    const db = createDb(c.env.DB)
    const body = c.req.valid("json")
    const key = c.req.header("idempotency-key")
    if (!key || !idempotencyKeyPattern.test(key)) throw new BadRequestError("Send an Idempotency-Key header (16 to 64 letters, digits, - or _), one per attempt.", "IDEMPOTENCY_KEY_REQUIRED")

    let name: string
    let phone: string
    if ("id" in body.customer) {
      const existing = await db.select({ name: customers.name, phone: customers.phone }).from(customers).where(eq(customers.id, body.customer.id)).get()
      if (!existing) throw new BadRequestError("Customer not found", "CUSTOMER_NOT_FOUND")
      name = existing.name
      phone = existing.phone
    } else {
      name = body.customer.name
      phone = body.customer.phone
    }
    // The admin sets no price and no delivery fee: lines take the variant price, the fee comes from the zone. Same rules as the storefront.
    const { replayed, order } = await placeOrder(
      { d1: c.env.DB, channel: "phone", actorUserId: c.get("authUser")?.id ?? null, idempotencyKey: key },
      { customerName: name, customerPhone: phone, discountCode: body.discountCode, deliveryZoneId: body.deliveryZoneId, deliveryAddress: body.deliveryAddress, notes: body.notes, payment: body.payment, items: body.items },
    )
    return c.json({ id: order.id, orderNumber: order.orderNumber, totalAmount: toTaka(order.totalAmount) }, replayed ? 200 : 201)
  })
  .openapi(editLinesRoute, async (c) => {
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const { promoRemoved } = await editOrderLines(c.env.DB, { orderId: id, items: body.items, removePromo: body.removePromo === true, note: body.note ?? null, actorUserId: c.get("authUser")?.id ?? null })
    return c.json({ order: await readAdminOrder(createDb(c.env.DB), id), promoRemoved }, 200)
  })
  .openapi(returnRoute, async (c) => {
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await recordReturn(c.env.DB, {
      orderId: id,
      note: body.note ?? null,
      items: body.items,
      refundAmount: body.refundAmount === undefined ? undefined : toPaisa(body.refundAmount),
      refundOverrideReason: body.refundOverrideReason ?? null,
      actorUserId: c.get("authUser")?.id ?? null,
    })
    return c.json({ returnId: result.returnId, refundAmount: toTaka(result.refundAmount), suggestedRefund: toTaka(result.suggestedRefund), wholeOrder: result.wholeOrder }, 201)
  })
