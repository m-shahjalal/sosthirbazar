import { createRoute, z } from "@hono/zod-openapi"

import { facetCountsSchema, facetParam, listParams } from "../../../lib/list"
import { adminOrderSchema } from "./detail"

export const listOrdersQuery = z.object({
  ...listParams,
  status: facetParam("Order statuses, comma separated"),
  payment: facetParam("Payment statuses, comma separated"),
  awaitingPayment: facetParam("1 for orders with a manual payment waiting for verification, 0 for the others"),
})
export type ListOrdersQuery = z.infer<typeof listOrdersQuery>

export const updateOrderStatusBody = z.object({
  orderStatus: z.enum(["pending", "confirmed", "processing", "out_for_delivery", "delivered", "cancelled", "refunded"]),
  note: z.string().trim().max(500).optional(),
})

export const listAdminOrdersRoute = createRoute({
  method: "get",
  path: "/orders",
  tags: ["Admin"],
  request: {
    query: listOrdersQuery,
  },
  responses: {
    200: {
      description: "One page of orders, newest first unless sorted by placedAt or amount",
      content: {
        "application/json": {
          schema: z.object({
            orders: z.array(
              z.object({
                id: z.string(),
                orderNumber: z.string(),
                channel: z.string(),
                customerName: z.string(),
                customerPhone: z.string(),
                shippingAddress: z.string().nullable(),
                orderStatus: z.string(),
                paymentStatus: z.string(),
                totalAmount: z.number(),
                placedAt: z.string(),
                itemCount: z.number(),
                /** The pending manual payment, when there is one (oldest first on the dashboard card). */
                awaitingPayment: z
                  .object({ paymentId: z.string(), senderNumber: z.string().nullable(), methodNameBn: z.string().nullable(), methodNameEn: z.string().nullable(), transactionId: z.string().nullable(), amount: z.number(), createdAt: z.string() })
                  .nullable(),
                allowedTransitions: z.array(z.string()),
              })
            ),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
          }),
        },
      },
    },
  },
})

export const updateOrderStatusRoute = createRoute({
  method: "patch",
  path: "/orders/{id}/status",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: updateOrderStatusBody,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Order status updated",
      content: {
        "application/json": {
          schema: z.object({ id: z.string(), orderStatus: z.string(), allowedTransitions: z.array(z.string()) }),
        },
      },
    },
    409: {
      description: "Not a valid transition from the order's current status, or PAYMENT_UNVERIFIED: a manual payment is waiting for verification, PAYMENT_FAILED: it failed and the order needs cash on delivery or a cancel",
      content: {
        "application/json": {
          schema: z.object({ error: z.string(), code: z.enum(["INVALID_TRANSITION", "PAYMENT_UNVERIFIED", "PAYMENT_FAILED"]), allowed: z.array(z.string()) }),
        },
      },
    },
  },
})

export const getAdminOrderRoute = createRoute({
  method: "get",
  path: "/orders/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: {
      description: "Full order detail including line items, returns and the edit history",
      content: { "application/json": { schema: z.object({ order: adminOrderSchema }) } },
    },
    404: {
      description: "Order not found",
      content: {
        "application/json": { schema: z.object({ error: z.string() }) },
      },
    },
  },
})
