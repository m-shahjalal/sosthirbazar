import { OpenAPIHono } from "@hono/zod-openapi"
import { sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { AppError, BadRequestError } from "../../../lib/app-errors"
import { computeProfit, type ProfitLine } from "./profit"
import { dhakaDayOf } from "../../../lib/time"
import type { AppEnv } from "../../../lib/types"
import { profitRoute } from "./profit-schema"
import { fromPaisa } from "../../../lib/money"

export const toTaka = (paisa: number) => fromPaisa(paisa)

export const profitRoutes = new OpenAPIHono<AppEnv>()
  .openapi(profitRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { from, to, groupBy } = c.req.valid("query")
    if (from > to) throw new BadRequestError("The start date is after the end date", "BAD_RANGE")
    if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 366 * 86_400_000) throw new BadRequestError("Choose at most one year", "RANGE_TOO_LONG")
    if (Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`))) throw new AppError("Invalid date", 400, "BAD_DATE")

    const day = dhakaDayOf("o.placed_at")
    const lines = await db.all<ProfitLine & { discount: number }>(sql`
      select oi.id as id, oi.order_id as orderId, oi.quantity as quantity, oi.unit_price as unitPrice, oi.unit_cost as unitCost,
        oi.product_name as productName, p.id as productId, cat.id as categoryId, cat.name as categoryName, o.discount_amount as discount, ${sql.raw(day)} as day,
        coalesce((select sum(ri.quantity) from order_return_items ri where ri.order_item_id = oi.id and ri.disposition = 'restock'), 0) as restocked,
        coalesce((select sum(ri.quantity) from order_return_items ri where ri.order_item_id = oi.id and ri.disposition = 'damaged'), 0) as damaged
      from order_items oi
      join orders o on o.id = oi.order_id
      left join variants v on v.id = oi.variant_id
      left join products p on p.id = v.product_id
      left join categories cat on cat.id = p.category_id
      where o.order_status = 'delivered' and ${sql.raw(day)} between ${from} and ${to}`)
    const discountByOrder = new Map(lines.map((line) => [line.orderId, line.discount]))
    const report = computeProfit(lines, discountByOrder, groupBy)
    const margin = (revenue: number, profit: number) => (revenue > 0 ? Math.round((profit / revenue) * 10000) / 100 : 0)
    return c.json(
      {
        from,
        to,
        groupBy,
        totals: { ...report.totals, revenue: toTaka(report.totals.revenue), cost: toTaka(report.totals.cost), profit: toTaka(report.totals.profit) },
        rows: report.rows.map((row) => ({ ...row, revenue: toTaka(row.revenue), cost: toTaka(row.cost), profit: toTaka(row.profit), marginPercent: margin(row.revenue, row.profit) })),
      },
      200,
    )
  })
