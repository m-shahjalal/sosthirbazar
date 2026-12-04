
import {
  type TrafficSource,
} from "../../../database/schema"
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
    integrations: {
      metaPixel: boolean
      metaCapi: boolean
      ga4: boolean
      gtm: boolean
      tiktok: boolean
    }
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
  /** Sessions that reached each step in the period. `orders` comes from the orders table, never from the events. */
  funnel: { sessions: number; productView: number; addToCart: number; beginCheckout: number; orders: number }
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
