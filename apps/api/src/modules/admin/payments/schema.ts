import { createRoute, z } from "@hono/zod-openapi"

import { errorResponse } from "../../../lib/http-schemas"
import { paymentMethodsResponseSchema, paymentMethodsSchema } from "./methods"

const idParams = z.object({ id: z.string() })

const paymentSchema = z.object({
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
})

const paymentsResponse = z.object({
  paymentFee: z.number(),
  totalAmount: z.number(),
  payments: z.array(paymentSchema),
})

export const verifyRoute = createRoute({
  method: "post",
  path: "/orders/{id}/payments/{paymentId}/verify",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string(), paymentId: z.string() }),
    body: { content: { "application/json": { schema: z.object({ status: z.enum(["paid", "failed"]), note: z.string().trim().max(300).optional() }) } } },
  },
  responses: {
    200: { description: "The payment after verification", content: { "application/json": { schema: paymentsResponse } } },
    404: errorResponse("Order or payment not found"),
    409: errorResponse("The payment is not pending"),
  },
})

export const retryRoute = createRoute({
  method: "post",
  path: "/orders/{id}/payments",
  tags: ["Admin"],
  request: {
    params: idParams,
    body: {
      content: {
        "application/json": {
          schema: z.object({ method: z.string().min(1).max(32), senderNumber: z.string().max(30), transactionId: z.string().max(60) }),
        },
      },
    },
  },
  responses: {
    201: { description: "A new pending manual charge", content: { "application/json": { schema: paymentsResponse } } },
    400: errorResponse("Invalid method, sender number or TrxID"),
    404: errorResponse("Order not found"),
    409: errorResponse("A payment is already pending or paid, or the TrxID was used"),
  },
})

export const switchRoute = createRoute({
  method: "post",
  path: "/orders/{id}/switch-to-cod",
  tags: ["Admin"],
  request: { params: idParams },
  responses: {
    200: { description: "The order now owes cash on delivery", content: { "application/json": { schema: paymentsResponse } } },
    404: errorResponse("Order not found"),
    409: errorResponse("The latest payment is not a failed manual payment"),
  },
})

export const getSettingsPaymentMethodsRoute = createRoute({
  method: "get",
  path: "/settings/payment-methods",
  tags: ["Admin"],
  responses: { 200: { description: "Payment methods with how many payments each has", content: { "application/json": { schema: paymentMethodsResponseSchema } } } },
})

export const putSettingsPaymentMethodsRoute = createRoute({
  method: "put",
  path: "/settings/payment-methods",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: paymentMethodsSchema } } } },
  responses: {
    200: { description: "Saved payment methods", content: { "application/json": { schema: paymentMethodsResponseSchema } } },
    400: errorResponse("An enabled manual method lacks a number or instructions, or a field is invalid"),
    409: errorResponse("A method with payments cannot be removed"),
  },
})
