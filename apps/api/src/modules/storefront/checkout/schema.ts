import { createRoute, z } from "@hono/zod-openapi"

import { errorSchema } from "../../../lib/http-schemas"
import { trackingContextSchema } from "../events/tracking/schema"

const createOrderSchema = z.object({
  customerName: z.string().min(2),
  customerPhone: z.string().min(10).max(30),
  discountCode: z.string().trim().min(1).max(40).optional(),
  deliveryZoneId: z.string(),
  deliveryAddress: z.string().min(5),
  notes: z.string().optional(),
  /** Defaults to cash on delivery. A manual method (bKash, Nagad, ...) also needs the sender number and the TrxID. */
  payment: z
    .object({
      method: z.string().min(1).max(32),
      senderNumber: z.string().max(30).optional(),
      transactionId: z.string().max(60).optional(),
    })
    .optional(),
  /** What the browser knows for the ad platforms (page, cookies, consent). Optional: an order never depends on it. */
  tracking: trackingContextSchema.optional(),
  items: z
    .array(
      // Strict: the old `productId` shape is refused, items are variants now.
      z.strictObject({
        variantId: z.string(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1)
    .max(100),
})

const placedOrderSchema = z.object({
  orderNumber: z.string(),
  totalAmount: z.number(),
  deliveryFee: z.number(),
  discountAmount: z.number(),
  subtotalAmount: z.number(),
  paymentFee: z.number(),
  payment: z.object({ method: z.string(), status: z.literal("pending") }),
})

export const postOrderRoute = createRoute({
  method: "post",
  path: "/orders",
  tags: ["Storefront"],
  request: {
    headers: z.object({
      "idempotency-key": z.string().optional().openapi({ description: "Required. One value per checkout attempt (16 to 64 letters, digits, - or _). A repeat of the same request returns the first order (200)." }),
    }),
    body: {
      content: {
        "application/json": {
          schema: createOrderSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Replay of an earlier placement with the same Idempotency-Key and body: the original order",
      content: { "application/json": { schema: placedOrderSchema } },
    },
    201: {
      description: "Order created",
      content: { "application/json": { schema: placedOrderSchema } },
    },
    400: { description: "Invalid phone, promo code, zone, product, payment method, sender number or TrxID", content: { "application/json": { schema: errorSchema } } },
    409: { description: "Out of stock, promo code used up, DUPLICATE_TRANSACTION (the TrxID was already used), IDEMPOTENCY_KEY_REUSED (same key, different body) or IN_PROGRESS", content: { "application/json": { schema: errorSchema } } },
    429: { description: "RATE_LIMITED: too many orders from this client or for this phone. Retry-After says how long to wait.", content: { "application/json": { schema: errorSchema } } },
  },
})

export const postDiscountsValidateRoute = createRoute({
  method: "post",
  path: "/discounts/validate",
  tags: ["Storefront"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            code: z.string().min(1),
            subtotal: z.number().min(0),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Validate promo code against subtotal",
      content: {
        "application/json": {
          schema: z.object({
            valid: z.boolean(),
            code: z.string(),
            name: z.string().optional(),
            type: z.string().optional(),
            discountAmount: z.number(),
            freeDelivery: z.boolean(),
            message: z.string(),
            /** Why a code was refused (valid=false): NOT_FOUND_OR_EXPIRED, USAGE_LIMIT_REACHED or MIN_ORDER_NOT_MET. Stable, unlike message. */
            reason: z.enum(["NOT_FOUND_OR_EXPIRED", "USAGE_LIMIT_REACHED", "MIN_ORDER_NOT_MET"]).optional(),
            /** Taka; only with MIN_ORDER_NOT_MET. */
            minOrderAmount: z.number().optional(),
          }),
        },
      },
    },
    400: { description: "VALIDATION_ERROR: a field is missing or invalid (for example a negative subtotal)", content: { "application/json": { schema: errorSchema } } },
  },
})
