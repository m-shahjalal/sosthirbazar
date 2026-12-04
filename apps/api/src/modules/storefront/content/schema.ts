import { createRoute, z } from "@hono/zod-openapi"

import { publicPaymentMethodSchema } from "../../admin/payments/methods"

export const getSettingsRoute = createRoute({
  method: "get",
  path: "/settings",
  tags: ["Storefront"],
  responses: {
    200: {
      description: "Public storefront CMS and tracking pixel configuration",
      content: {
        "application/json": {
          schema: z.object({
            homepage: z.record(z.string(), z.unknown()),
            store: z.object({
              name: z.string(),
              hotline: z.string(),
              email: z.string(),
              address: z.string(),
              city: z.string(),
              country: z.string(),
            }),
            paymentMethods: z.array(publicPaymentMethodSchema),
            /** Whether customers can sign in with an SMS code (spec 005). */
            customerLogin: z.boolean(),
            tracking: z.object({
              metaPixelId: z.string(),
              metaEnabled: z.boolean(),
              trackPageView: z.boolean(),
              trackViewContent: z.boolean(),
              trackAddToCart: z.boolean(),
              trackInitiateCheckout: z.boolean(),
              trackPurchase: z.boolean(),
              trackSearch: z.boolean(),
              trackAddPaymentInfo: z.boolean(),
              trackAddToWishlist: z.boolean(),
              trackCompleteRegistration: z.boolean(),
              googleAnalyticsId: z.string(),
              gtmContainerId: z.string(),
              tiktokPixelId: z.string(),
              requireConsent: z.boolean(),
            }),
          }),
        },
      },
    },
  },
})
