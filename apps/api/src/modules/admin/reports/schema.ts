
import { createRoute, z } from "@hono/zod-openapi"


export const getAnalyticsRoute = createRoute({
  method: "get",
  path: "/analytics",
  tags: ["Admin"],
  request: {
    query: z.object({
      period: z.coerce.number().int().min(1).max(365).optional(),
    }),
  },
  responses: {
    200: {
      description: "Dashboard analytics summary, revenue trend, and breakdowns",
      content: {
        "application/json": {
          schema: z.object({
            kpis: z.object({
              totalRevenue: z.number(),
              todayRevenue: z.number(),
              totalOrders: z.number(),
              pendingOrders: z.number(),
              avgOrderValue: z.number(),
              totalProducts: z.number(),
              lowStockCount: z.number(),
              outOfStockCount: z.number(),
              activeDiscounts: z.number(),
              publishedStorefrontCount: z.number(),
            }),
            revenueTrend: z.array(
              z.object({
                date: z.string(),
                label: z.string(),
                revenue: z.number(),
                orders: z.number(),
              })
            ),
            statusBreakdown: z.array(
              z.object({
                status: z.string(),
                count: z.number(),
              })
            ),
            categoryBreakdown: z.array(
              z.object({
                name: z.string(),
                productCount: z.number(),
                stockValue: z.number(),
              })
            ),
          }),
        },
      },
    },
  },
})
