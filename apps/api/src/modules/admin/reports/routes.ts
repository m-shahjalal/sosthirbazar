import { OpenAPIHono } from "@hono/zod-openapi"
import { asc, count, eq, isNull, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { categories, discounts, orders, products, storefrontProducts, variants } from "../../../database/schema"
import { effectiveDiscountStatus } from "../discounts/evaluate"
import { orderTotalSql } from "../payments/ledger"
import { dhakaDate, dhakaDayOf } from "../../../lib/time"
import type { AppEnv } from "../../../lib/types"
import { variantLevelSql } from "../products/variants"
import { getAnalyticsRoute } from "./schema"
import { fromPaisa } from "../../../lib/money"

export const reportsRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getAnalyticsRoute, async (c) => {
      const db = createDb(c.env.DB)
      const periodDays = c.req.valid("query").period ?? 14
      // Days are Dhaka calendar days (UTC+6), not UTC days.
      const todayKey = dhakaDate()
      const dayKeys = Array.from({ length: periodDays }, (_, i) =>
        dhakaDate(new Date(Date.now() - (periodDays - 1 - i) * 86_400_000)),
      )
      const day = sql.raw(dhakaDayOf("placed_at"))
      const live = sql`order_status not in ('cancelled', 'refunded')`

      const [orderRows, totals, trendRows, productRows, categoryRows, discountRows, storefrontRows] = await Promise.all([
        db.select({ orderStatus: orders.orderStatus, count: count() }).from(orders).groupBy(orders.orderStatus),
        db
          .select({
            revenue: sql<number>`coalesce(sum(case when ${live} then ${orderTotalSql} end), 0)`.mapWith(Number),
            today: sql<number>`coalesce(sum(case when ${live} and ${day} = ${todayKey} then ${orderTotalSql} end), 0)`.mapWith(Number),
            live: sql<number>`coalesce(sum(case when ${live} then 1 end), 0)`.mapWith(Number),
          })
          .from(orders)
          .get(),
        db
          .select({
            date: sql<string>`${day}`,
            revenue: sql<number>`sum(${orderTotalSql})`.mapWith(Number),
            orders: count(),
          })
          .from(orders)
          .where(sql`${live} and ${day} >= ${dayKeys[0]}`)
          .groupBy(sql`${day}`),
        db
          .select({
            categoryId: products.categoryId,
            // Table-qualified by hand (see products.ts): the value of a product is the sum over its live variants.
            stockValue: sql<number>`coalesce((select sum(variants.price * variants.stock_quantity) from variants where variants.product_id = products.id and variants.status = 'active' and variants.stock_quantity > 0), 0)`.mapWith(Number),
          })
          .from(products),
        db.select({ id: categories.id, name: categories.name, parentId: categories.parentId }).from(categories).orderBy(asc(categories.sortOrder)),
        db.select({ status: effectiveDiscountStatus() }).from(discounts).where(isNull(discounts.deletedAt)),
        db.select({ status: storefrontProducts.status }).from(storefrontProducts),
      ])

      // Low and out are counted per active variant against its own threshold (see lib/variants.ts).
      const levels = await db
        .select({
          low: sql<number>`coalesce(sum(case when ${variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)} = 'low' then 1 else 0 end), 0)`.mapWith(Number),
          out: sql<number>`coalesce(sum(case when ${variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)} = 'out' then 1 else 0 end), 0)`.mapWith(Number),
        })
        .from(variants)
        .where(eq(variants.status, "active"))
        .get()

      const totalRevenue = fromPaisa(totals?.revenue ?? 0)
      const todayRevenue = fromPaisa(totals?.today ?? 0)
      const liveOrders = totals?.live ?? 0
      const totalOrders = orderRows.reduce((sum, row) => sum + row.count, 0)
      const trendByDay = new Map(trendRows.map((row) => [row.date, row]))
      const revenueTrend = dayKeys.map((date) => ({
        date,
        label: date.slice(5), // MM-DD
        revenue: fromPaisa(trendByDay.get(date)?.revenue ?? 0),
        orders: trendByDay.get(date)?.orders ?? 0,
      }))

      // Status breakdown
      const statusBreakdown = orderRows.map((row) => ({ status: row.orderStatus, count: row.count }))

      // Category inventory breakdown
      const catMap = new Map<string, { productCount: number; stockValue: number }>()
      for (const p of productRows) {
        const cur = catMap.get(p.categoryId) ?? { productCount: 0, stockValue: 0 }
        cur.productCount += 1
        cur.stockValue += fromPaisa(p.stockValue)
        catMap.set(p.categoryId, cur)
      }
      // Roll every category up into its top-level ancestor so the chart shows a readable handful of rows.
      const parentOf = new Map(categoryRows.map((cat) => [cat.id, cat.parentId]))
      const rootOf = (id: string) => {
        let current = id
        const seen = new Set<string>()
        for (let parent = parentOf.get(current); parent && parentOf.has(parent) && !seen.has(parent); parent = parentOf.get(current)) {
          seen.add(current)
          current = parent
        }
        return current
      }
      const rolled = new Map<string, { productCount: number; stockValue: number }>()
      for (const [id, stats] of catMap) {
        const root = rootOf(id)
        const cur = rolled.get(root) ?? { productCount: 0, stockValue: 0 }
        cur.productCount += stats.productCount
        cur.stockValue += stats.stockValue
        rolled.set(root, cur)
      }
      const categoryBreakdown = categoryRows
        .filter((cat) => rootOf(cat.id) === cat.id)
        .map((cat) => {
          const stats = rolled.get(cat.id) ?? { productCount: 0, stockValue: 0 }
          return { name: cat.name, productCount: stats.productCount, stockValue: stats.stockValue }
        })

      return c.json(
        {
          kpis: {
            totalRevenue,
            todayRevenue,
            totalOrders,
            pendingOrders: orderRows.find((o) => o.orderStatus === "pending")?.count ?? 0,
            avgOrderValue: liveOrders > 0 ? Math.round(totalRevenue / liveOrders) : 0,
            totalProducts: productRows.length,
            lowStockCount: levels?.low ?? 0,
            outOfStockCount: levels?.out ?? 0,
            activeDiscounts: discountRows.filter((d) => d.status === "active")
              .length,
            publishedStorefrontCount: storefrontRows.filter(
              (sp) => sp.status === "published"
            ).length,
          },
          revenueTrend,
          statusBreakdown,
          categoryBreakdown,
        },
        200
      )
    })
