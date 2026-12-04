import { OpenAPIHono } from "@hono/zod-openapi"
import { and, eq } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { orders } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { normalizeOrderNumber } from "./order-number"
import { normalizePhone } from "../../../lib/phone"
import { limits } from "../../../lib/rate-limit"
import { readStorefrontOrder } from "./order-view"
import type { AppEnv } from "../../../lib/types"
import { rateLimit } from "../../../middleware/rate-limit"
import { getOrderRoute } from "./schema"

const router = new OpenAPIHono<AppEnv>()
router.use("/orders/:orderNumber", rateLimit("lookup", limits.lookup))

export const ordersRoutes = router
  .openapi(getOrderRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { orderNumber } = c.req.valid("param")
    const { phone } = c.req.valid("query")

    // An order number alone is not a credential: the phone must match, and a mismatch looks like "not found".
    // An unknown number, a wrong phone and a malformed phone all end in the same 404 with the same body, so nothing leaks.
    const normalized = normalizePhone(phone)
    const order = normalized ? await readStorefrontOrder(db, and(eq(orders.orderNumber, normalizeOrderNumber(orderNumber)), eq(orders.customerPhone, normalized))) : null
    if (!order) throw new NotFoundError("Order not found")
    return c.json(order, 200)
  })
