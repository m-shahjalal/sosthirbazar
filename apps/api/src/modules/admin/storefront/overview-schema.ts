import { createRoute, z } from "@hono/zod-openapi"

import { json } from "../../../lib/http-schemas"

const series = z.array(z.object({ date: z.string(), value: z.number() }))

const pairSeries = z.array(z.object({ date: z.string(), value: z.number(), previousValue: z.number() }))

export const getStorefrontStatsRoute = createRoute({
  method: "get",
  path: "/storefront/stats",
  tags: ["Admin"],
  responses: {
    200: json(
      "Storefront KPIs for the last 30 days (Dhaka days, storefront channel, cancelled and refunded orders left out)",
      z.object({
        days: z.number(),
        orders: z.object({ total: z.number(), previous: z.number(), series }),
        revenue: z.object({ total: z.number(), previous: z.number(), series }),
        averageOrder: z.object({ value: z.number(), previous: z.number(), series }),
        catalog: z.object({ published: z.number(), hidden: z.number() }),
        stock: z.object({ inStock: z.number(), low: z.number(), out: z.number() }),
        topProducts: z.array(z.object({ name: z.string(), units: z.number() })),
      }),
    ),
  },
})

export const getStorefrontOverviewRoute = createRoute({
  method: "get",
  path: "/storefront/overview",
  tags: ["Admin"],
  request: {
    query: z.object({
      days: z.coerce.number().int().refine((v) => v === 7 || v === 30 || v === 90, "days must be 7, 30, or 90").optional(),
    }),
  },
  responses: {
    200: json(
      "Full Storefront Overview metrics, health checks, traffic sources, top products and activity",
      z.object({
        days: z.number(),
        profile: z.object({
          storeName: z.string(),
          status: z.enum(["published", "draft"]),
          visibility: z.literal("public"),
          lastUpdated: z.string().nullable(),
          completion: z.number(),
          integrations: z.object({
            metaPixel: z.boolean(),
            metaCapi: z.boolean(),
            ga4: z.boolean(),
            gtm: z.boolean(),
            tiktok: z.boolean(),
          }),
        }),
        funnel: z.object({ sessions: z.number(), productView: z.number(), addToCart: z.number(), beginCheckout: z.number(), orders: z.number() }),
        performance: z.object({
          visitors: z.object({ total: z.number(), previous: z.number(), series: pairSeries }),
          pageViews: z.object({ total: z.number(), previous: z.number(), series: pairSeries }),
          conversionRate: z.object({ value: z.number(), previous: z.number() }),
          addToCart: z.object({ total: z.number(), previous: z.number(), series: pairSeries }),
          orders: z.object({ total: z.number(), previous: z.number(), series: pairSeries }),
          revenue: z.object({ total: z.number(), previous: z.number(), series: pairSeries }),
          averageOrder: z.object({ value: z.number(), previous: z.number() }),
        }),
        trafficSources: z.array(z.object({ source: z.enum(["direct", "social", "search", "referral"]), visitors: z.number(), percentage: z.number() })),
        engagement: z.object({
          avgSessionSeconds: z.object({ value: z.number(), previous: z.number() }),
          bounceRate: z.object({ value: z.number(), previous: z.number() }),
          productViews: z.object({ total: z.number(), previous: z.number() }),
        }),
        topProducts: z.array(
          z.object({
            id: z.string(),
            productId: z.string(),
            name: z.string(),
            views: z.number(),
            addToCart: z.number(),
            units: z.number(),
          }),
        ),
        catalog: z.object({ published: z.number(), hidden: z.number() }),
        stock: z.object({ inStock: z.number(), low: z.number(), out: z.number() }),
        health: z.array(
          z.object({
            key: z.enum([
              "storePublished",
              "profileComplete",
              "productsPublished",
              "bannerImage",
              "navigationConfigured",
              "seoConfigured",
              "deliveryAndPayment",
            ]),
            ok: z.boolean(),
            href: z.string(),
          }),
        ),
        activities: z.array(
          z.object({
            id: z.string(),
            type: z.enum([
              "product_published",
              "banner_updated",
              "collection_updated",
              "profile_updated",
              "seo_updated",
              "order_placed",
            ]),
            title: z.string(),
            detail: z.string().nullable(),
            timestamp: z.string(),
            href: z.string(),
          }),
        ),
      }),
    ),
  },
})
