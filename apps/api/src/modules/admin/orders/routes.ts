import { OpenAPIHono } from "@hono/zod-openapi"
import type { Context } from "hono"

import { createDb } from "../../../database/client"
import type { OrderStatus } from "../../../database/schema"
import type { AppEnv } from "../../../lib/types"
import { readAdminOrder } from "./detail"
import { getAdminOrderRoute, listAdminOrdersRoute, updateOrderStatusRoute } from "./schema"
import { changeOrderStatus, listAdminOrders } from "./service"
import { allowedTransitions } from "./status"

function invalidTransition(c: Context, from: string, to: string, allowed: string[]) {
  return c.json(
    { error: `An order that is ${from} cannot be changed to ${to}`, code: "INVALID_TRANSITION" as const, allowed },
    409,
  )
}

function paymentBlocksConfirm(c: Context, from: string, failed: boolean) {
  return c.json(
    failed
      ? { error: "The payment failed. Switch the order to cash on delivery or cancel it.", code: "PAYMENT_FAILED" as const, allowed: allowedTransitions(from as OrderStatus, "failed") }
      : { error: "A manual payment is waiting for verification. Mark it paid or failed before confirming the order.", code: "PAYMENT_UNVERIFIED" as const, allowed: allowedTransitions(from as OrderStatus, "pending", true) },
    409,
  )
}

export const ordersRoutes = new OpenAPIHono<AppEnv>()
  .openapi(listAdminOrdersRoute, async (c) => c.json(await listAdminOrders(createDb(c.env.DB), c.req.valid("query")), 200))
  .openapi(updateOrderStatusRoute, async (c) => {
    const { id } = c.req.valid("param")
    const { orderStatus, note } = c.req.valid("json")
    const result = await changeOrderStatus(createDb(c.env.DB), { id, orderStatus, note, actor: c.get("authUser")?.id ?? null })
    if (result.kind === "payment_blocked") return paymentBlocksConfirm(c, result.from, result.failed)
    if (result.kind === "invalid") return invalidTransition(c, result.from, result.to, result.allowed)
    return c.json({ id, orderStatus: result.orderStatus, allowedTransitions: result.allowedTransitions }, 200)
  })
  .openapi(getAdminOrderRoute, async (c) => c.json({ order: await readAdminOrder(createDb(c.env.DB), c.req.valid("param").id) }, 200))
