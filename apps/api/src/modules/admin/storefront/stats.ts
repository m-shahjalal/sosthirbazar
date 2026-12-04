import { sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { dhakaDate, dhakaDayOf } from "../../../lib/time"
import { orderTotalSql } from "../payments/ledger"
import { productLevelSql } from "../products/variants"
import { fromPaisa } from "../../../lib/money"

export interface StorefrontStats {
  days: number
  orders: { total: number; previous: number; series: { date: string; value: number }[] }
  revenue: { total: number; previous: number; series: { date: string; value: number }[] }
  averageOrder: { value: number; previous: number; series: { date: string; value: number }[] }
  catalog: { published: number; hidden: number }
  stock: { inStock: number; low: number; out: number }
  topProducts: { name: string; units: number }[]
}

const DAY_MS = 86_400_000

/** Storefront channel, orders that still count (not cancelled or refunded), the last `days` Dhaka days against the days before. */
export async function readStorefrontStats(db: Db, days = 30, at: Date = new Date()): Promise<StorefrontStats> {
  const keys = Array.from({ length: days }, (_, i) => dhakaDate(new Date(at.getTime() - (days - 1 - i) * DAY_MS)))
  const previousStart = dhakaDate(new Date(at.getTime() - (2 * days - 1) * DAY_MS))
  const day = sql.raw(dhakaDayOf("placed_at"))
  const live = sql`channel = 'storefront' and order_status not in ('cancelled', 'refunded')`

  const [dayRows, publishedRow, hiddenRow, levels, top] = await Promise.all([
    db.all<{ date: string; orders: number; revenue: number }>(
      sql`select ${day} as date, count(*) as orders, coalesce(sum(${orderTotalSql}), 0) as revenue from orders where ${live} and ${day} >= ${previousStart} and ${day} <= ${keys[days - 1]} group by ${day}`,
    ),
    db.get<{ n: number }>(sql`select count(*) as n from storefront_products sp join products p on p.id = sp.product_id where sp.status = 'published' and p.status = 'active'`),
    db.get<{ n: number }>(sql`select count(*) as n from products p where p.status = 'active' and not exists (select 1 from storefront_products sp where sp.product_id = p.id and sp.status = 'published')`),
    db.all<{ level: "in" | "low" | "out"; n: number }>(
      sql`select level, count(*) as n from (select ${productLevelSql} as level from products join storefront_products sp on sp.product_id = products.id where sp.status = 'published' and products.status = 'active') group by level`,
    ),
    db.all<{ name: string; units: number }>(
      sql`select p.name as name, sum(oi.quantity) as units from order_items oi join orders on orders.id = oi.order_id join variants v on v.id = oi.variant_id join products p on p.id = v.product_id where ${live} and ${day} >= ${keys[0]} group by p.id order by units desc, p.name limit 5`,
    ),
  ])

  const byDay = new Map(dayRows.map((row) => [row.date, { orders: Number(row.orders), revenue: Number(row.revenue) }]))
  const current = new Set(keys)
  let previousOrders = 0
  let previousRevenue = 0
  for (const [date, value] of byDay) {
    if (!current.has(date)) {
      previousOrders += value.orders
      previousRevenue += value.revenue
    }
  }
  const ordersSeries = keys.map((date) => ({ date, value: byDay.get(date)?.orders ?? 0 }))
  const revenueSeries = keys.map((date) => ({ date, value: fromPaisa(byDay.get(date)?.revenue ?? 0) }))
  const totalOrders = ordersSeries.reduce((sum, p) => sum + p.value, 0)
  const totalRevenuePaisa = keys.reduce((sum, date) => sum + (byDay.get(date)?.revenue ?? 0), 0)
  const level = new Map(levels.map((row) => [row.level, Number(row.n)]))
  return {
    days,
    orders: { total: totalOrders, previous: previousOrders, series: ordersSeries },
    revenue: { total: fromPaisa(totalRevenuePaisa), previous: fromPaisa(previousRevenue), series: revenueSeries },
    averageOrder: {
      value: totalOrders > 0 ? Math.round(fromPaisa(totalRevenuePaisa) / totalOrders) : 0,
      previous: previousOrders > 0 ? Math.round(fromPaisa(previousRevenue) / previousOrders) : 0,
      series: keys.map((date) => {
        const value = byDay.get(date)
        return { date, value: value && value.orders > 0 ? Math.round(fromPaisa(value.revenue) / value.orders) : 0 }
      }),
    },
    catalog: { published: Number(publishedRow?.n ?? 0), hidden: Number(hiddenRow?.n ?? 0) },
    stock: { inStock: level.get("in") ?? 0, low: level.get("low") ?? 0, out: level.get("out") ?? 0 },
    topProducts: top.map((row) => ({ name: row.name, units: Number(row.units) })),
  }
}

/* ------------------------------------------------------------ public config */
