import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { readPublicPaymentMethods } from "../../admin/payments/methods"
import { readHomepage, readStoreProfile, readTracking } from "../../admin/settings/store"
import type { AppEnv } from "../../../lib/types"
import { customerLoginEnabled } from "../../../services/sms"
import { getSettingsRoute } from "./schema"

export const contentRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getSettingsRoute, async (c) => {
      const db = createDb(c.env.DB)
      const [homepage, tracking, store, paymentMethods] = await Promise.all([readHomepage(db), readTracking(db), readStoreProfile(db), readPublicPaymentMethods(db)])
      // Not cached at the edge (middleware/cache.ts): a few single-row reads, and an admin save
      // must show on the next storefront load.
      return c.json(
        {
          homepage,
          paymentMethods,
          customerLogin: customerLoginEnabled(c.env),
          store: { name: store.storeName, hotline: store.hotline, email: store.email, address: store.address, city: store.city, country: store.country },
          tracking: {
            metaPixelId: tracking.metaPixelId,
            metaEnabled: tracking.metaEnabled,
            trackPageView: tracking.events.PageView,
            trackViewContent: tracking.events.ViewContent,
            trackAddToCart: tracking.events.AddToCart,
            trackInitiateCheckout: tracking.events.InitiateCheckout,
            trackPurchase: tracking.events.Purchase,
            trackSearch: tracking.events.Search,
            trackAddPaymentInfo: tracking.events.AddPaymentInfo,
            trackAddToWishlist: tracking.events.AddToWishlist,
            trackCompleteRegistration: tracking.events.CompleteRegistration,
            googleAnalyticsId: tracking.googleAnalyticsId,
            gtmContainerId: tracking.gtmContainerId,
            tiktokPixelId: tracking.tiktokPixelId,
            requireConsent: tracking.requireConsent,
          },
        },
        200
      )
    })
