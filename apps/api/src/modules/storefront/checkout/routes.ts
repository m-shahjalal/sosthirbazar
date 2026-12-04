import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { BadRequestError } from "../../../lib/app-errors"
import { evaluateDiscount } from "../../admin/discounts/evaluate"
import { idempotencyKeyPattern } from "../../../lib/idempotency"
import { placeOrder } from "./service"
import { limits } from "../../../lib/rate-limit"
import { trackPlacedOrder } from "../events/tracking/purchase"
import type { AppEnv } from "../../../lib/types"
import { clientId, enforce, rateLimit, realClientIp } from "../../../middleware/rate-limit"
import { postDiscountsValidateRoute, postOrderRoute } from "./schema"
import { fromPaisa, toPaisa } from "../../../lib/money"

// A body that fails validation is a clean 400 with a stable code, not the raw Zod issue list.
const router = new OpenAPIHono<AppEnv>({
  defaultHook: (result) => {
    if (!result.success) throw new BadRequestError("Invalid request", "VALIDATION_ERROR", { fields: result.error.issues.map((issue) => issue.path.join(".")) })
  },
})
router.use("/discounts/validate", rateLimit("validate", limits.validate))

export const checkoutRoutes = router
  .openapi(postOrderRoute, async (c) => {
    const body = c.req.valid("json")
    const key = c.req.header("idempotency-key")
    if (!key || !idempotencyKeyPattern.test(key)) {
      throw new BadRequestError("Send an Idempotency-Key header (16 to 64 letters, digits, - or _), one per checkout attempt.", "IDEMPOTENCY_KEY_REQUIRED")
    }
    const headers = c.req.raw.headers
    const { replayed, order } = await placeOrder(
      {
        d1: c.env.DB,
        channel: "storefront",
        actorUserId: null,
        idempotencyKey: key,
        // Only a request that is going to create an order counts: a replay of the same key never does.
        beforePlace: async (phone) => {
          await enforce(c.env, headers, { bucket: `order:ip:${clientId(headers)}`, ...limits.orderClient })
          await enforce(c.env, headers, { bucket: `order:phone:${phone}`, ...limits.orderPhone })
        },
      },
      body,
    )
    if (!replayed) {
      const purchase = trackPlacedOrder({
        env: c.env,
        db: createDb(c.env.DB),
        order,
        customer: { phone: body.customerPhone, name: body.customerName },
        context: body.tracking,
        clientIp: realClientIp(headers),
        userAgent: headers.get("user-agent") ?? undefined,
        requestId: c.get("requestId"),
      })
      try {
        c.executionCtx.waitUntil(purchase)
      } catch {
        void purchase
      }
    }
    return c.json(
      {
        orderNumber: order.orderNumber,
        subtotalAmount: fromPaisa(order.subtotalAmount),
        deliveryFee: fromPaisa(order.deliveryFee),
        discountAmount: fromPaisa(order.discountAmount),
        totalAmount: fromPaisa(order.totalAmount),
        paymentFee: fromPaisa(order.paymentFee),
        payment: order.payment,
      },
      replayed ? 200 : 201,
    )
  })
  .openapi(postDiscountsValidateRoute, async (c) => {
      const db = createDb(c.env.DB)
      const { code, subtotal } = c.req.valid("json")
      const result = await evaluateDiscount(db, code, toPaisa(subtotal))

      if (!result.valid) {
        return c.json(
          { valid: false, code: result.code, reason: result.reason, minOrderAmount: result.minOrderAmount, discountAmount: 0, freeDelivery: false, message: result.message },
          200
        )
      }
      return c.json(
        {
          valid: true,
          code: result.code,
          name: result.discount.name,
          type: result.discount.type,
          discountAmount: fromPaisa(result.discountAmount),
          freeDelivery: result.freeDelivery,
          message: "প্রোমো কোড সফলভাবে প্রয়োগ হয়েছে",
        },
        200
      )
    })
