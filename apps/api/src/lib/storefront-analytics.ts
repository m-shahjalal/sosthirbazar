import { z } from "@hono/zod-openapi"
import { desc, eq, sql } from "drizzle-orm"

import type { Db } from "../database/client"
import {
  collections,
  orders,
  products,
  storeProfile,
  storeSeo,
  storefrontEvents,
  storefrontHomepage,
  storefrontProducts,
  storefrontSessions,
  trafficSources,
  storefrontEventTypes,
  type TrafficSource,
} from "../database/schema"
import { fromPaisa } from "./money"
import { orderTotalSql } from "./payments"
import { dhakaDate, dhakaDayOf } from "./time"
import { productLevelSql } from "./variants"

const DAY_MS = 86_400_000
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/

export const analyticsEventInput = z.object({
  sessionId: z.string().regex(ID_PATTERN),
  visitorId: z.string().regex(ID_PATTERN),
  eventType: z.enum(storefrontEventTypes),
  source: z.enum(trafficSources).default("direct"),
  productId: z.string().max(64).optional(),
  path: z.string().trim().max(300).default("/"),
})
export type AnalyticsEventInput = z.infer<typeof analyticsEventInput>

/**
 * Records a first-party storefront engagement event and updates the browsing session's last-seen timestamp.
 * Unknown product IDs are ignored (recorded as null) so stale client links never fail tracking.
 */
export async function recordStorefrontEvent(db: Db, input: AnalyticsEventInput, at: Date = new Date()): Promise<void> {
  const now = at.toISOString()
  let resolvedProductId: string | null = null
  if (input.productId) {
    const found = await db.select({ id: products.id }).from(products).where(eq(products.id, input.productId)).get()
    resolvedProductId = found?.id ?? null
  }
  const path = input.path.startsWith("/") ? input.path : `/${input.path}`

  await db.batch([
    db
      .insert(storefrontSessions)
      .values({
        id: input.sessionId,
        visitorId: input.visitorId,
        source: input.source,
        startedAt: now,
        lastSeenAt: now,
      })
      .onConflictDoUpdate({
        target: storefrontSessions.id,
        set: { lastSeenAt: now },
      }),
    db.insert(storefrontEvents).values({
      id: crypto.randomUUID(),
      sessionId: input.sessionId,
      eventType: input.eventType,
      productId: resolvedProductId,
      path,
      createdAt: now,
    }),
  ])
}

export interface OverviewSeriesPoint {
  date: string
  value: number
  previousValue: number
}

export interface StorefrontHealthItem {
  key:
    | "storePublished"
    | "profileComplete"
    | "productsPublished"
    | "bannerImage"
    | "navigationConfigured"
    | "seoConfigured"
    | "deliveryAndPayment"
  ok: boolean
  href: string
}

export interface StorefrontActivityItem {
  id: string
  type:
    | "product_published"
    | "banner_updated"
    | "collection_updated"
    | "profile_updated"
    | "seo_updated"
    | "order_placed"
  title: string
  detail: string | null
  timestamp: string
  href: string
}

export interface StorefrontOverview {
  days: number
  profile: {
    storeName: string
    status: "published" | "draft"
    visibility: "public"
    lastUpdated: string | null
    completion: number
  }
  performance: {
    visitors: { total: number; previous: number; series: OverviewSeriesPoint[] }
    pageViews: { total: number; previous: number; series: OverviewSeriesPoint[] }
    conversionRate: { value: number; previous: number }
    addToCart: { total: number; previous: number; series: OverviewSeriesPoint[] }
    orders: { total: number; previous: number; series: OverviewSeriesPoint[] }
    revenue: { total: number; previous: number; series: OverviewSeriesPoint[] }
    averageOrder: { value: number; previous: number }
  }
  trafficSources: { source: TrafficSource; visitors: number; percentage: number }[]
  engagement: {
    avgSessionSeconds: { value: number; previous: number }
    bounceRate: { value: number; previous: number }
    productViews: { total: number; previous: number }
  }
  topProducts: { id: string; productId: string; name: string; views: number; addToCart: number; units: number }[]
  catalog: { published: number; hidden: number }
  stock: { inStock: number; low: number; out: number }
  health: StorefrontHealthItem[]
  activities: StorefrontActivityItem[]
}

function buildPairSeries(
  keys: readonly string[],
  prevKeys: readonly string[],
  map: Map<string, number>,
): OverviewSeriesPoint[] {
  return keys.map((date, index) => {
    const prevDate = prevKeys[index]
    return {
      date,
      value: map.get(date) ?? 0,
      previousValue: prevDate ? (map.get(prevDate) ?? 0) : 0,
    }
  })
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Full Storefront Overview payload for `days` Dhaka calendar days (7, 30, or 90) compared against
 * the immediately preceding period of the same length.
 */
export async function readStorefrontOverview(db: Db, days = 30, at: Date = new Date()): Promise<StorefrontOverview> {
  const keys = Array.from({ length: days }, (_, i) => dhakaDate(new Date(at.getTime() - (days - 1 - i) * DAY_MS)))
  const prevKeys = Array.from({ length: days }, (_, i) => dhakaDate(new Date(at.getTime() - (2 * days - 1 - i) * DAY_MS)))
  const currentStart = keys[0]!
  const currentEnd = keys[days - 1]!
  const previousStart = prevKeys[0]!
  const previousEnd = prevKeys[days - 1]!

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
    topProductRows,
    recentPublishedProducts,
    recentCollections,
    recentOrders,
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
      sql`select ${orderDay} as date, count(*) as orders, coalesce(sum(${orderTotalSql}), 0) as revenue from orders where ${liveOrder} and ${orderDay} >= ${previousStart} and ${orderDay} <= ${currentEnd} group by ${orderDay}`,
    ),
    db.all<{ date: string; visitors: number }>(
      sql`select ${sessionDay} as date, count(distinct visitor_id) as visitors from storefront_sessions where ${sessionDay} >= ${previousStart} and ${sessionDay} <= ${currentEnd} group by ${sessionDay}`,
    ),
    db.get<{ current: number; previous: number }>(
      sql`select
        count(distinct case when ${sessionDay} >= ${currentStart} and ${sessionDay} <= ${currentEnd} then visitor_id end) as current,
        count(distinct case when ${sessionDay} >= ${previousStart} and ${sessionDay} <= ${previousEnd} then visitor_id end) as previous
      from storefront_sessions
      where ${sessionDay} >= ${previousStart} and ${sessionDay} <= ${currentEnd}`,
    ),
    db.all<{ date: string; eventType: string; total: number }>(
      sql`select ${eventDay} as date, event_type as eventType, count(*) as total from storefront_events where ${eventDay} >= ${previousStart} and ${eventDay} <= ${currentEnd} group by ${eventDay}, event_type`,
    ),
    db.all<{ period: "current" | "previous"; sessions: number; bounces: number; avgSeconds: number }>(
      sql`select
        case when ${sessionDay} >= ${currentStart} then 'current' else 'previous' end as period,
        count(*) as sessions,
        sum(case when (select count(*) from storefront_events se where se.session_id = s.id and se.event_type = 'page_view') <= 1 then 1 else 0 end) as bounces,
        coalesce(avg(max(0, (julianday(s.last_seen_at) - julianday(s.started_at)) * 86400.0)), 0) as avgSeconds
      from storefront_sessions s
      where ${sessionDay} >= ${previousStart} and ${sessionDay} <= ${currentEnd}
      group by period`,
    ),
    db.all<{ source: TrafficSource; visitors: number }>(
      sql`select source, count(distinct visitor_id) as visitors from storefront_sessions where ${sessionDay} >= ${currentStart} and ${sessionDay} <= ${currentEnd} group by source`,
    ),
    db.all<{ id: string; productId: string; name: string; views: number; addToCart: number; units: number }>(
      sql`select
        sp.id as id,
        p.id as productId,
        coalesce(sp.display_title, p.name) as name,
        coalesce((select count(*) from storefront_events se where se.product_id = p.id and se.event_type = 'product_view' and ${sql.raw(dhakaDayOf("se.created_at"))} >= ${currentStart} and ${sql.raw(dhakaDayOf("se.created_at"))} <= ${currentEnd}), 0) as views,
        coalesce((select count(*) from storefront_events se where se.product_id = p.id and se.event_type = 'add_to_cart' and ${sql.raw(dhakaDayOf("se.created_at"))} >= ${currentStart} and ${sql.raw(dhakaDayOf("se.created_at"))} <= ${currentEnd}), 0) as addToCart,
        coalesce((select sum(oi.quantity) from order_items oi join orders o on o.id = oi.order_id join variants v on v.id = oi.variant_id where v.product_id = p.id and o.channel = 'storefront' and o.order_status not in ('cancelled', 'refunded') and ${sql.raw(dhakaDayOf("o.placed_at"))} >= ${currentStart} and ${sql.raw(dhakaDayOf("o.placed_at"))} <= ${currentEnd}), 0) as units
      from storefront_products sp
      join products p on p.id = sp.product_id
      where sp.status = 'published' and p.status = 'active'
      order by (views + addToCart * 3 + units * 5) desc, units desc, name asc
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
  ])

  const currentSet = new Set(keys)
  const prevSet = new Set(prevKeys)

  // Orders & Revenue
  const orderMap = new Map<string, number>()
  const revenueMap = new Map<string, number>()
  let currentOrders = 0
  let previousOrders = 0
  let currentRevenuePaisa = 0
  let previousRevenuePaisa = 0
  for (const row of orderDayRows) {
    const count = Number(row.orders)
    const rev = Number(row.revenue)
    orderMap.set(row.date, count)
    revenueMap.set(row.date, fromPaisa(rev))
    if (currentSet.has(row.date)) {
      currentOrders += count
      currentRevenuePaisa += rev
    } else if (prevSet.has(row.date)) {
      previousOrders += count
      previousRevenuePaisa += rev
    }
  }

  // Visitors
  const visitorMap = new Map(visitorDayRows.map((row) => [row.date, Number(row.visitors)]))
  const currentVisitors = Number(visitorTotalsRow?.current ?? 0)
  const previousVisitors = Number(visitorTotalsRow?.previous ?? 0)

  // Events (page_view, product_view, add_to_cart)
  const pageViewMap = new Map<string, number>()
  const addToCartMap = new Map<string, number>()
  let currentPageViews = 0
  let previousPageViews = 0
  let currentAddToCart = 0
  let previousAddToCart = 0
  let currentProductViews = 0
  let previousProductViews = 0

  for (const row of eventDayRows) {
    const total = Number(row.total)
    const isCurrent = currentSet.has(row.date)
    const isPrev = prevSet.has(row.date)
    if (row.eventType === "page_view") {
      pageViewMap.set(row.date, total)
      if (isCurrent) currentPageViews += total
      else if (isPrev) previousPageViews += total
    } else if (row.eventType === "add_to_cart") {
      addToCartMap.set(row.date, total)
      if (isCurrent) currentAddToCart += total
      else if (isPrev) previousAddToCart += total
    } else if (row.eventType === "product_view") {
      if (isCurrent) currentProductViews += total
      else if (isPrev) previousProductViews += total
    }
  }

  // Session duration & bounce rate
  const currentSessionMetric = sessionMetricsRows.find((r) => r.period === "current")
  const prevSessionMetric = sessionMetricsRows.find((r) => r.period === "previous")
  const avgSessionCurrent = currentSessionMetric && Number(currentSessionMetric.sessions) > 0 ? Math.round(Number(currentSessionMetric.avgSeconds)) : 0
  const avgSessionPrev = prevSessionMetric && Number(prevSessionMetric.sessions) > 0 ? Math.round(Number(prevSessionMetric.avgSeconds)) : 0
  const bounceCurrent =
    currentSessionMetric && Number(currentSessionMetric.sessions) > 0
      ? round1((Number(currentSessionMetric.bounces) / Number(currentSessionMetric.sessions)) * 100)
      : 0
  const bouncePrev =
    prevSessionMetric && Number(prevSessionMetric.sessions) > 0
      ? round1((Number(prevSessionMetric.bounces) / Number(prevSessionMetric.sessions)) * 100)
      : 0

  // Conversion rate
  const convCurrent = currentVisitors > 0 ? Math.min(100, round1((currentOrders / currentVisitors) * 100)) : 0
  const convPrev = previousVisitors > 0 ? Math.min(100, round1((previousOrders / previousVisitors) * 100)) : 0

  // Traffic sources
  const sourceCounts = new Map(sourceRows.map((row) => [row.source, Number(row.visitors)]))
  const totalSourceVisitors = trafficSources.reduce((sum, s) => sum + (sourceCounts.get(s) ?? 0), 0)
  const sources = trafficSources.map((source) => {
    const visitors = sourceCounts.get(source) ?? 0
    return {
      source,
      visitors,
      percentage: totalSourceVisitors > 0 ? Math.round((visitors / totalSourceVisitors) * 100) : 0,
    }
  })

  // Catalog & stock
  const published = Number(publishedRow?.n ?? 0)
  const hidden = Number(hiddenRow?.n ?? 0)
  const levelMap = new Map(stockLevels.map((r) => [r.level, Number(r.n)]))

  // Health & completion
  const profileComplete = Boolean(
    profileRow?.name?.trim() && (profileRow.hotline.trim() || profileRow.email.trim()) && profileRow.address.trim(),
  )
  const bannerImageOk = Number(heroImageCountRow?.n ?? 0) > 0
  const navOk = Number(navCountRow?.n ?? 0) > 0 || Number(menuItemCountRow?.n ?? 0) > 0
  const seoOk = Boolean(seoRow?.siteTitle?.trim() && seoRow?.metaDescription?.trim())
  const deliveryPaymentOk = Number(activeZonesRow?.n ?? 0) > 0 && Number(activePaymentsRow?.n ?? 0) > 0

  const health: StorefrontHealthItem[] = [
    { key: "storePublished", ok: published > 0 || Boolean(homepageRow), href: "/online-store/builder" },
    { key: "profileComplete", ok: profileComplete, href: "/settings/store" },
    { key: "productsPublished", ok: published > 0, href: "/products" },
    { key: "bannerImage", ok: bannerImageOk, href: "/online-store/builder" },
    { key: "navigationConfigured", ok: navOk, href: "/online-store/builder" },
    { key: "seoConfigured", ok: seoOk, href: "/online-store/builder" },
    { key: "deliveryAndPayment", ok: deliveryPaymentOk, href: "/settings/delivery-zones" },
  ]
  const completion = Math.round((health.filter((item) => item.ok).length / health.length) * 100)

  // Last updated
  const candidates = [
    profileRow?.updatedAt,
    homepageRow?.updatedAt,
    seoRow?.updatedAt,
    recentPublishedProducts[0]?.updatedAt,
    recentCollections[0]?.updatedAt,
  ].filter((value): value is string => Boolean(value))
  const lastUpdated = candidates.length > 0 ? candidates.sort().at(-1)! : null

  // Recent storefront activities
  const activities: StorefrontActivityItem[] = [
    ...recentPublishedProducts.map((p) => ({
      id: `prod-${p.id}`,
      type: "product_published" as const,
      title: p.name,
      detail: null,
      timestamp: p.updatedAt,
      href: `/products/${p.id}`,
    })),
    ...(homepageRow?.updatedAt
      ? [
          {
            id: "homepage-banner",
            type: "banner_updated" as const,
            title: "Storefront homepage",
            detail: null,
            timestamp: homepageRow.updatedAt,
            href: "/online-store/builder",
          },
        ]
      : []),
    ...(profileRow?.updatedAt
      ? [
          {
            id: "store-profile",
            type: "profile_updated" as const,
            title: profileRow.name || "Store profile",
            detail: null,
            timestamp: profileRow.updatedAt,
            href: "/settings/store",
          },
        ]
      : []),
    ...(seoRow?.updatedAt
      ? [
          {
            id: "store-seo",
            type: "seo_updated" as const,
            title: seoRow.siteTitle || "SEO",
            detail: null,
            timestamp: seoRow.updatedAt,
            href: "/online-store/builder",
          },
        ]
      : []),
    ...recentCollections.map((c) => ({
      id: `col-${c.id}`,
      type: "collection_updated" as const,
      title: c.titleEn || c.titleBn,
      detail: null,
      timestamp: c.updatedAt,
      href: "/online-store/builder",
    })),
    ...recentOrders.map((o) => ({
      id: `ord-${o.id}`,
      type: "order_placed" as const,
      title: o.orderNumber,
      detail: o.customerName,
      timestamp: o.placedAt,
      href: `/orders/${o.id}`,
    })),
  ]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 12)

  return {
    days,
    profile: {
      storeName: profileRow?.name?.trim() || "Bagdad",
      status: published > 0 ? "published" : "draft",
      visibility: "public",
      lastUpdated,
      completion,
    },
    performance: {
      visitors: { total: currentVisitors, previous: previousVisitors, series: buildPairSeries(keys, prevKeys, visitorMap) },
      pageViews: { total: currentPageViews, previous: previousPageViews, series: buildPairSeries(keys, prevKeys, pageViewMap) },
      conversionRate: { value: convCurrent, previous: convPrev },
      addToCart: { total: currentAddToCart, previous: previousAddToCart, series: buildPairSeries(keys, prevKeys, addToCartMap) },
      orders: { total: currentOrders, previous: previousOrders, series: buildPairSeries(keys, prevKeys, orderMap) },
      revenue: { total: fromPaisa(currentRevenuePaisa), previous: fromPaisa(previousRevenuePaisa), series: buildPairSeries(keys, prevKeys, revenueMap) },
      averageOrder: {
        value: currentOrders > 0 ? Math.round(fromPaisa(currentRevenuePaisa) / currentOrders) : 0,
        previous: previousOrders > 0 ? Math.round(fromPaisa(previousRevenuePaisa) / previousOrders) : 0,
      },
    },
    trafficSources: sources,
    engagement: {
      avgSessionSeconds: { value: avgSessionCurrent, previous: avgSessionPrev },
      bounceRate: { value: bounceCurrent, previous: bouncePrev },
      productViews: { total: currentProductViews, previous: previousProductViews },
    },
    topProducts: topProductRows.map((row) => ({
      id: row.id,
      productId: row.productId,
      name: row.name,
      views: Number(row.views),
      addToCart: Number(row.addToCart),
      units: Number(row.units),
    })),
    catalog: { published, hidden },
    stock: { inStock: levelMap.get("in") ?? 0, low: levelMap.get("low") ?? 0, out: levelMap.get("out") ?? 0 },
    health,
    activities,
  }
}
