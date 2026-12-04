import { createRoute, z } from "@hono/zod-openapi"

import { storefrontProductSchema } from "../catalog/schema"
import { homeSectionsSchema } from "../../admin/storefront/home-sections"

const text = z.object({ bn: z.string(), en: z.string().nullable() })

export const getHomeConfigRoute = createRoute({
  method: "get",
  path: "/home-config",
  tags: ["Storefront"],
  responses: {
    200: {
      description: "Hero, top badge, header navigation categories, home collections, store information and SEO",
      content: {
        "application/json": {
          schema: z.object({
            hero: z.object({
              announcementEnabled: z.boolean(),
              announcementText: z.string(),
              announcementHref: z.string(),
              heroBadge: z.string(),
              heroTitle: z.string(),
              heroSubtitle: z.string(),
              heroCtaLabel: z.string(),
              heroCtaHref: z.string(),
              images: z.array(z.object({ url: z.string(), alt: z.string() })),
            }),
            nav: z.array(z.object({ id: z.string(), name: z.string(), nameEn: z.string().nullable(), slug: z.string(), parentId: z.string().nullable(), path: z.string(), href: z.string() })),
            info: z.object({
              hotline: z.string(),
              whatsapp: z.string(),
              email: z.string(),
              address: z.string(),
              about: z.string(),
              mission: z.string(),
              vision: z.string(),
              social: z.array(z.object({ platform: z.string(), url: z.string() })),
            }),
            sections: homeSectionsSchema,
            seo: z.object({ siteTitle: z.string(), metaDescription: z.string(), ogImageUrl: z.string(), keywords: z.string() }),
            collections: z.array(z.object({ id: z.string(), slug: z.string(), title: text, description: z.object({ bn: z.string().nullable(), en: z.string().nullable() }), type: z.string(), productIds: z.array(z.string()), products: z.array(storefrontProductSchema) })),
          }),
        },
      },
    },
  },
})
