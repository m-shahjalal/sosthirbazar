import { createRoute, z } from "@hono/zod-openapi"

const profitRowSchema = z.object({ key: z.string(), label: z.string(), orders: z.number(), revenue: z.number(), cost: z.number(), profit: z.number(), marginPercent: z.number() })

export const profitRoute = createRoute({
  method: "get",
  path: "/analytics/profit",
  tags: ["Admin"],
  request: {
    query: z.object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      groupBy: z.enum(["day", "product", "category"]).default("day"),
    }),
  },
  responses: {
    200: {
      description: "Gross profit of delivered orders placed on Dhaka days from..to, in taka",
      content: {
        "application/json": {
          schema: z.object({
            from: z.string(),
            to: z.string(),
            groupBy: z.string(),
            totals: z.object({ revenue: z.number(), cost: z.number(), profit: z.number(), marginPercent: z.number(), orders: z.number(), unknownCostOrders: z.number() }),
            rows: z.array(profitRowSchema),
          }),
        },
      },
    },
  },
})
