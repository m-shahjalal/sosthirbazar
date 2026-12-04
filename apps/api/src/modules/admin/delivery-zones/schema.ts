import { createRoute, z } from "@hono/zod-openapi"

import { takaAmount } from "../../../lib/money"

export const getDeliveryZonesRoute = createRoute({
  method: "get",
  path: "/delivery-zones",
  tags: ["Admin"],
  responses: {
    200: {
      description: "List all delivery zones",
      content: {
        "application/json": {
          schema: z.object({
            zones: z.array(
              z.object({
                id: z.string(),
                name: z.string(),
                city: z.string(),
                deliveryFee: z.number(),
                freeDeliveryThreshold: z.number(),
                estimatedMinutes: z.number(),
                isActive: z.boolean(),
              })
            ),
          }),
        },
      },
    },
  },
})

export const patchDeliveryZonesByIdRoute = createRoute({
  method: "patch",
  path: "/delivery-zones/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().optional(),
            city: z.string().optional(),
            deliveryFee: takaAmount.optional(),
            freeDeliveryThreshold: takaAmount.optional(),
            estimatedMinutes: z.number().int().min(1).optional(),
            isActive: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Delivery zone updated",
      content: {
        "application/json": {
          schema: z.object({ id: z.string(), ok: z.boolean() }),
        },
      },
    },
  },
})
