import { createRoute, z } from "@hono/zod-openapi"

import { storefrontOrderSchema } from "./order-view"

export const getOrderRoute = createRoute({
  method: "get",
  path: "/orders/{orderNumber}",
  tags: ["Storefront"],
  request: {
    params: z.object({
      orderNumber: z.string(),
    }),
    query: z.object({
      phone: z.string().openapi({ description: "The phone number the order was placed with" }),
    }),
  },
  responses: {
    200: {
      description: "Order tracking details",
      content: { "application/json": { schema: storefrontOrderSchema } },
    },
  },
})
