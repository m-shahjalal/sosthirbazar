import { createRoute, z } from "@hono/zod-openapi"

import { customerStatuses, } from "../../../database/schema"
import { facetCountsSchema, facetParam, listParams } from "../../../lib/list"

const customerRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  status: z.enum(customerStatuses),
  orderCount: z.number(),
  /** Taka, net of cancelled and refunded orders and of returned lines. */
  totalSpend: z.number(),
  lastOrderAt: z.string().nullable(),
  createdAt: z.string(),
})

const statsSchema = z.object({ orderCount: z.number(), totalSpend: z.number(), lastOrderAt: z.string().nullable() })

export const listCustomersRoute = createRoute({
  method: "get",
  path: "/customers",
  tags: ["Admin"],
  request: {
    query: z.object({
      ...listParams,
      status: facetParam("Customer statuses (active, blocked), comma separated"),
      hasOrders: facetParam("1 for customers with orders, 0 for those without"),
    }),
  },
  responses: {
    200: {
      description: "One page of customers; sort by name, orders, spend, lastOrder or createdAt",
      content: { "application/json": { schema: z.object({ rows: z.array(customerRowSchema), total: z.number(), all: z.number(), facets: facetCountsSchema }) } },
    },
  },
})

export const getCustomerRoute = createRoute({
  method: "get",
  path: "/customers/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: {
      description: "A customer with addresses and order statistics",
      content: {
        "application/json": {
          schema: z.object({
            customer: customerRowSchema.omit({ orderCount: true, totalSpend: true, lastOrderAt: true }),
            addresses: z.array(
              z.object({ id: z.string(), label: z.string(), addressLine1: z.string(), addressLine2: z.string().nullable(), postalCode: z.string().nullable(), isDefault: z.boolean(), zoneId: z.string(), zoneName: z.string(), city: z.string() }),
            ),
            stats: statsSchema,
            /** Storefront account (spec 005): the customer proved the phone with an SMS code at least once. */
            account: z.object({ hasAccount: z.boolean(), createdAt: z.string().nullable() }),
          }),
        },
      },
    },
    404: { description: "Customer not found", content: { "application/json": { schema: z.object({ error: z.string() }) } } },
  },
})

export const customerOrdersRoute = createRoute({
  method: "get",
  path: "/customers/{id}/orders",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }), query: z.object({ ...listParams }) },
  responses: {
    200: {
      description: "One page of the customer's orders, newest first unless sorted by placedAt or amount",
      content: {
        "application/json": {
          schema: z.object({
            orders: z.array(
              z.object({ id: z.string(), orderNumber: z.string(), channel: z.string(), orderStatus: z.string(), paymentStatus: z.string(), totalAmount: z.number(), placedAt: z.string(), itemCount: z.number() }),
            ),
            total: z.number(),
          }),
        },
      },
    },
  },
})

export const updateCustomerRoute = createRoute({
  method: "patch",
  path: "/customers/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            status: z.enum(customerStatuses).optional(),
            name: z.string().trim().min(2).max(120).optional(),
            email: z.union([z.literal(""), z.string().trim().email().max(200)]).nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "The updated customer", content: { "application/json": { schema: z.object({ id: z.string(), status: z.enum(customerStatuses), name: z.string(), email: z.string().nullable() }) } } },
    404: { description: "Customer not found", content: { "application/json": { schema: z.object({ error: z.string() }) } } },
  },
})
