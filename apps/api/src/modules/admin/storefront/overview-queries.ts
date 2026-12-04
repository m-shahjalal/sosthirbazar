import { desc, eq, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import {
  collections,
  orders,
  products,
  storeProfile,
  storeSeo,
  storefrontHomepage,
  storefrontProducts,
  type TrafficSource,
} from "../../../database/schema"
import { orderTotalSql } from "../payments/ledger"
import { readTracking } from "../settings/store"
import { dhakaDayOf } from "../../../lib/time"
import { productLevelSql } from "../products/variants"

/** The UTC bounds of the overview: the previous period followed by the current one. */
export interface OverviewWindow {
  rangeStart: string
  rangeEnd: string
  currentFrom: string
  previousTo: string
}

/** Every read behind the overview, in one parallel round trip. Raw rows only; overview.ts turns them into the payload. */
export async function readOverviewRows(db: Db, { rangeStart, rangeEnd, currentFrom, previousTo }: OverviewWindow) {
  const eventDay = sql.raw(dhakaDayOf("created_at"))
  const sessionDay = sql.raw(dhakaDayOf("started_at"))
  const orderDay = sql.raw(dhakaDayOf("placed_at"))
  const liveOrder = sql`channel = 'storefront' and order_status not in ('cancelled', 'refunded')`

  const [
    profileRow,
    homepageRow,
    seoRow,
    heroImageCountRow,
    navCountRow,
    menuItemCountRow,
    activeZonesRow,
    activePaymentsRow,
    publishedRow,
    hiddenRow,
    stockLevels,
    orderDayRows,
    visitorDayRows,
    visitorTotalsRow,
    eventDayRows,
    sessionMetricsRows,
    sourceRows,
    funnelRows,
    topProductRows,
    recentPublishedProducts,
    recentCollections,
    recentOrders,
    tracking,
  ] = await Promise.all([
    db.select().from(storeProfile).where(eq(storeProfile.id, 1)).get(),
    db.select({ updatedAt: storefrontHomepage.updatedAt }).from(storefrontHomepage).where(eq(storefrontHomepage.id, 1)).get(),
    db.select().from(storeSeo).where(eq(storeSeo.id, 1)).get(),
    db.get<{ n: number }>(sql`select count(*) as n from storefront_hero_images`),
    db.get<{ n: number }>(sql`select count(*) as n from storefront_nav_categories`),
    db.get<{ n: number }>(sql`select count(*) as n from menu_items`),
    db.get<{ n: number }>(sql`select count(*) as n from delivery_zones where status = 'active'`),
    db.get<{ n: number }>(sql`select count(*) as n from payment_methods where enabled = 1`),
    db.get<{ n: number }>(sql`select count(*) as n from storefront_products sp join products p on p.id = sp.product_id where sp.status = 'published' and p.status = 'active'`),
    db.get<{ n: number }>(sql`select count(*) as n from products p where p.status = 'active' and not exists (select 1 from storefront_products sp where sp.product_id = p.id and sp.status = 'published')`),
    db.all<{ level: "in" | "low" | "out"; n: number }>(
      sql`select level, count(*) as n from (select ${productLevelSql} as level from products join storefront_products sp on sp.product_id = products.id where sp.status = 'published' and products.status = 'active') group by level`,
    ),
    db.all<{ date: string; orders: number; revenue: number }>(
      sql`select ${orderDay} as date, count(*) as orders, coalesce(sum(${orderTotalSql}), 0) as revenue from orders where ${liveOrder} and placed_at >= ${rangeStart} and placed_at < ${rangeEnd} group by ${orderDay}`,
    ),
    db.all<{ date: string; visitors: number }>(
      sql`select ${sessionDay} as date, count(distinct visitor_id) as visitors from storefront_sessions where started_at >= ${rangeStart} and started_at < ${rangeEnd} group by ${sessionDay}`,
    ),
    db.get<{ current: number; previous: number }>(
      sql`select
        count(distinct case when started_at >= ${currentFrom} and started_at < ${rangeEnd} then visitor_id end) as current,
        count(distinct case when started_at >= ${rangeStart} and started_at < ${previousTo} then visitor_id end) as previous
      from storefront_sessions
      where started_at >= ${rangeStart} and started_at < ${rangeEnd}`,
    ),
    db.all<{ date: string; eventType: string; total: number }>(
      sql`select ${eventDay} as date, event_type as eventType, count(*) as total from storefront_events where created_at >= ${rangeStart} and created_at < ${rangeEnd} group by ${eventDay}, event_type`,
    ),
    db.all<{ period: "current" | "previous"; sessions: number; bounces: number; avgSeconds: number }>(
      sql`select
        case when s.started_at >= ${currentFrom} then 'current' else 'previous' end as period,
        count(*) as sessions,
        sum(case when (select count(*) from storefront_events se where se.session_id = s.id and se.event_type = 'page_view') <= 1 then 1 else 0 end) as bounces,
        coalesce(avg(max(0, (julianday(s.last_seen_at) - julianday(s.started_at)) * 86400.0)), 0) as avgSeconds
      from storefront_sessions s
      where s.started_at >= ${rangeStart} and s.started_at < ${rangeEnd}
      group by period`,
    ),
    db.all<{ source: TrafficSource; visitors: number }>(
      sql`select source, count(distinct visitor_id) as visitors from storefront_sessions where started_at >= ${currentFrom} and started_at < ${rangeEnd} group by source`,
    ),
    db.all<{ eventType: string; sessions: number }>(
      sql`select event_type as eventType, count(distinct session_id) as sessions from storefront_events where event_type in ('product_view', 'add_to_cart', 'begin_checkout') and created_at >= ${currentFrom} and created_at < ${rangeEnd} group by event_type`,
    ),
    db.all<{ id: string; productId: string; name: string; views: number; addToCart: number; units: number }>(
      sql`select
        sp.id as id,
        p.id as productId,
        coalesce(sp.display_title, p.name) as name,
        coalesce(ev.views, 0) as views,
        coalesce(ev.addToCart, 0) as addToCart,
        coalesce(un.units, 0) as units
      from storefront_products sp
      join products p on p.id = sp.product_id
      left join (
        select product_id, sum(event_type = 'product_view') as views, sum(event_type = 'add_to_cart') as addToCart
        from storefront_events
        where event_type in ('product_view', 'add_to_cart') and product_id is not null and created_at >= ${currentFrom} and created_at < ${rangeEnd}
        group by product_id
      ) ev on ev.product_id = p.id
      left join (
        select v.product_id as product_id, sum(oi.quantity) as units
        from order_items oi
        join orders o on o.id = oi.order_id
        join variants v on v.id = oi.variant_id
        where o.channel = 'storefront' and o.order_status not in ('cancelled', 'refunded') and o.placed_at >= ${currentFrom} and o.placed_at < ${rangeEnd}
        group by v.product_id
      ) un on un.product_id = p.id
      where sp.status = 'published' and p.status = 'active'
      order by (coalesce(ev.views, 0) + coalesce(ev.addToCart, 0) * 3 + coalesce(un.units, 0) * 5) desc, units desc, name asc
      limit 5`,
    ),
    db
      .select({ id: products.id, name: products.name, updatedAt: storefrontProducts.updatedAt })
      .from(storefrontProducts)
      .innerJoin(products, eq(products.id, storefrontProducts.productId))
      .where(eq(storefrontProducts.status, "published"))
      .orderBy(desc(storefrontProducts.updatedAt))
      .limit(5),
    db
      .select({ id: collections.id, titleBn: collections.titleBn, titleEn: collections.titleEn, updatedAt: collections.updatedAt })
      .from(collections)
      .orderBy(desc(collections.updatedAt))
      .limit(4),
    db
      .select({ id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerName, placedAt: orders.placedAt })
      .from(orders)
      .where(eq(orders.channel, "storefront"))
      .orderBy(desc(orders.placedAt))
      .limit(5),
    readTracking(db),
  ])
  return {
    profileRow,
    homepageRow,
    seoRow,
    heroImageCountRow,
    navCountRow,
    menuItemCountRow,
    activeZonesRow,
    activePaymentsRow,
    publishedRow,
    hiddenRow,
    stockLevels,
    orderDayRows,
    visitorDayRows,
    visitorTotalsRow,
    eventDayRows,
    sessionMetricsRows,
    sourceRows,
    funnelRows,
    topProductRows,
    recentPublishedProducts,
    recentCollections,
    recentOrders,
    tracking,
  }
}
