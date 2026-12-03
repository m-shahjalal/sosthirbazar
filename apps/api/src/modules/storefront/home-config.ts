import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import { createDb } from "../../database/client"
import { readPublicHomeConfig } from "../../lib/storefront-editor"
import type { AppEnv } from "../../lib/types"

const text = z.object({ bn: z.string(), en: z.string().nullable() })

/** What the storefront renders from the admin Storefront page. Not cached at the edge, so a save shows on the next load. */
export const homeConfigModule = new OpenAPIHono<AppEnv>().openapi(
  createRoute({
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
              nav: z.array(z.object({ id: z.string(), name: z.string(), nameEn: z.string().nullable(), slug: z.string(), parentId: z.string().nullable() })),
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
              seo: z.object({ siteTitle: z.string(), metaDescription: z.string(), ogImageUrl: z.string(), keywords: z.string() }),
              collections: z.array(z.object({ id: z.string(), slug: z.string(), title: text, type: z.string(), productIds: z.array(z.string()) })),
            }),
          },
        },
      },
    },
  }),
  async (c) => {
    const config = await readPublicHomeConfig(createDb(c.env.DB))
    return c.json({ ...config, info: { ...config.info, social: config.info.social.filter((item) => item.url !== "") } }, 200)
  },
)
