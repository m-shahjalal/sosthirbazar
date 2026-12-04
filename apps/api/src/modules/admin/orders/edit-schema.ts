import { createRoute, z } from "@hono/zod-openapi"

import { returnDispositions } from "../../../database/schema"
import { errorSchema } from "../../../lib/http-schemas"
import { takaAmount } from "../../../lib/money"
import { adminOrderSchema } from "./detail"

const quantity = z.number().int().min(1).max(100)

export const createPhoneOrderRoute = createRoute({
  method: "post",
  path: "/orders",
  tags: ["Admin"],
  request: {
    headers: z.object({ "idempotency-key": z.string().optional().openapi({ description: "Required, one per attempt (16 to 64 letters, digits, - or _)." }) }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            customer: z.union([z.strictObject({ id: z.string() }), z.strictObject({ name: z.string().trim().min(2).max(120), phone: z.string().min(10).max(30) })]),
            deliveryZoneId: z.string(),
            deliveryAddress: z.string().trim().min(5),
            items: z.array(z.strictObject({ variantId: z.string(), quantity })).min(1).max(100),
            discountCode: z.string().trim().min(1).max(40).optional(),
            payment: z.object({ method: z.string().min(1).max(32), senderNumber: z.string().max(30).optional(), transactionId: z.string().max(60).optional() }).optional(),
            notes: z.string().trim().max(1000).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Replay of the same Idempotency-Key and body: the original order", content: { "application/json": { schema: z.object({ id: z.string(), orderNumber: z.string(), totalAmount: z.number() }) } } },
    201: { description: "Phone order created (channel phone, the staff member is on the first event)", content: { "application/json": { schema: z.object({ id: z.string(), orderNumber: z.string(), totalAmount: z.number() }) } } },
    400: { description: "Invalid customer, zone, item, promo or payment", content: { "application/json": { schema: errorSchema } } },
    403: { description: "The customer is blocked", content: { "application/json": { schema: errorSchema } } },
    409: { description: "Out of stock, promo used up, duplicate TrxID, key reused or in progress", content: { "application/json": { schema: errorSchema } } },
  },
})

export const editLinesRoute = createRoute({
  method: "patch",
  path: "/orders/{id}/items",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            items: z.array(z.strictObject({ variantId: z.string(), quantity: z.number().int().min(0).max(100) })).min(1).max(100),
            removePromo: z.boolean().optional().openapi({ description: "Confirms dropping a promo code the edited order no longer qualifies for" }),
            note: z.string().trim().max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "The updated order", content: { "application/json": { schema: z.object({ order: adminOrderSchema, promoRemoved: z.boolean() }) } } },
    409: { description: "Not pending, stock short, PROMO_INVALID (a warning, nothing saved), PAYMENT_ALREADY_PAID or ORDER_CHANGED", content: { "application/json": { schema: errorSchema.extend({ reason: z.string().optional(), minOrderAmount: z.number().optional(), discountAmount: z.number().optional() }) } } },
  },
})

export const returnRoute = createRoute({
  method: "post",
  path: "/orders/{id}/returns",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            note: z.string().trim().max(500).optional(),
            items: z.array(z.strictObject({ orderItemId: z.string(), quantity: z.number().int().min(1).max(100), disposition: z.enum(returnDispositions) })).min(1).max(100),
            refundAmount: takaAmount.optional().openapi({ description: "Taka. Overrides the suggested refund; needs refundOverrideReason" }),
            refundOverrideReason: z.string().trim().max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: "Return recorded", content: { "application/json": { schema: z.object({ returnId: z.string(), refundAmount: z.number(), suggestedRefund: z.number(), wholeOrder: z.boolean() }) } } },
    400: { description: "Invalid lines, or an override without a reason or above what is paid", content: { "application/json": { schema: errorSchema } } },
    409: { description: "Not delivered, or more than was sold and not yet returned", content: { "application/json": { schema: errorSchema } } },
  },
})
