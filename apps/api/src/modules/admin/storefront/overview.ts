

import type { Db } from "../../../database/client"
import {
  trafficSources,
} from "../../../database/schema"
import { fromPaisa } from "../../../lib/money"
import { dhakaDate, } from "../../../lib/time"
import { type OverviewWindow, readOverviewRows } from "./overview-queries"
import type { OverviewSeriesPoint, StorefrontActivityItem, StorefrontHealthItem, StorefrontOverview } from "./overview-types"

const DAY_MS = 86_400_000
/** Asia/Dhaka is a fixed UTC+6 (no DST). */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000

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
export async function readStorefrontOverview(
  db: Db,
  days = 30,
  at: Date = new Date(),
  options?: { metaAccessTokenConfigured?: boolean },
): Promise<StorefrontOverview> {
  const keys = Array.from({ length: days }, (_, i) => dhakaDate(new Date(at.getTime() - (days - 1 - i) * DAY_MS)))
  const prevKeys = Array.from({ length: days }, (_, i) => dhakaDate(new Date(at.getTime() - (2 * days - 1 - i) * DAY_MS)))
  const currentStart = keys[0]!
  const currentEnd = keys[days - 1]!
  const previousStart = prevKeys[0]!
  const previousEnd = prevKeys[days - 1]!

  // Filter on the raw columns with UTC bounds (Dhaka is a fixed +06:00, so a Dhaka day starts at 18:00Z the day before) so
  // the created_at / started_at / placed_at indexes apply; the day expression is only used to group the rows left.
  const dhakaDayStartUtc = (day: string) => new Date(Date.parse(`${day}T00:00:00.000Z`) - DHAKA_OFFSET_MS).toISOString()
  const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00.000Z`) + DAY_MS).toISOString().slice(0, 10)
  const rangeStart = dhakaDayStartUtc(previousStart)
  const rangeEnd = dhakaDayStartUtc(dayAfter(currentEnd))
  const currentFrom = dhakaDayStartUtc(currentStart)
  const previousTo = dhakaDayStartUtc(dayAfter(previousEnd))
  const window: OverviewWindow = { rangeStart, rangeEnd, currentFrom, previousTo }
  const {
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
  } = await readOverviewRows(db, window)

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

  const funnelSessions = new Map(funnelRows.map((row) => [row.eventType, Number(row.sessions)]))
  const sessionTotalCurrent = Number(sessionMetricsRows.find((r) => r.period === "current")?.sessions ?? 0)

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
      storeName: profileRow?.name?.trim() || "Sosthir Bazar",
      status: published > 0 ? "published" : "draft",
      visibility: "public",
      lastUpdated,
      completion,
      integrations: {
        metaPixel: Boolean(tracking.metaEnabled && tracking.metaPixelId.trim()),
        metaCapi: Boolean(tracking.metaEnabled && tracking.metaPixelId.trim() && options?.metaAccessTokenConfigured),
        ga4: Boolean(tracking.googleAnalyticsId.trim()),
        gtm: Boolean(tracking.gtmContainerId.trim()),
        tiktok: Boolean(tracking.tiktokPixelId.trim()),
      },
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
    funnel: {
      sessions: sessionTotalCurrent,
      productView: funnelSessions.get("product_view") ?? 0,
      addToCart: funnelSessions.get("add_to_cart") ?? 0,
      beginCheckout: funnelSessions.get("begin_checkout") ?? 0,
      orders: currentOrders,
    },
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
