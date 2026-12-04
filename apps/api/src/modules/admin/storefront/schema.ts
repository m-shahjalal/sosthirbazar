import { createRoute, z } from "@hono/zod-openapi"

import { errorResponse, json } from "../../../lib/http-schemas"
import { heroSchema } from "./hero"
import { homeSectionsSchema } from "./home-sections"
import { infoSchema, seoSchema } from "./store-info"

const navRow = z.object({ id: z.string(), name: z.string(), nameEn: z.string().nullable(), slug: z.string(), parentId: z.string().nullable() })

const navResult = z.object({ rows: z.array(navRow), max: z.number(), warnings: z.array(z.string()).optional() })

export const HOME_TAGS = ["home", "catalog"]

export const getStorefrontHeroRoute = createRoute({ method: "get", path: "/storefront/hero", tags: ["Admin"], responses: { 200: json("Hero and top badge", heroSchema) } })

export const putStorefrontHeroRoute = createRoute({
  method: "put",
  path: "/storefront/hero",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: heroSchema } } } },
  responses: { 200: json("Saved", heroSchema.extend({ warnings: z.array(z.string()).optional() })) },
})

export const getStorefrontSectionsRoute = createRoute({ method: "get", path: "/storefront/sections", tags: ["Admin"], responses: { 200: json("USP bar, promo banners and hero slides", homeSectionsSchema) } })

export const putStorefrontSectionsRoute = createRoute({
  method: "put",
  path: "/storefront/sections",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: homeSectionsSchema } } } },
  responses: { 200: json("Saved", homeSectionsSchema.extend({ warnings: z.array(z.string()).optional() })) },
})

export const getStorefrontNavRoute = createRoute({ method: "get", path: "/storefront/nav", tags: ["Admin"], responses: { 200: json("Header navigation categories in order", navResult) } })

export const putStorefrontNavRoute = createRoute({
  method: "put",
  path: "/storefront/nav",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: z.object({ categoryIds: z.array(z.string().min(1)) }) } } } },
  responses: { 200: json("Saved", navResult), 400: errorResponse("NAV_CATEGORIES_MAX, duplicate or unknown category") },
})

export const getStorefrontInfoRoute = createRoute({ method: "get", path: "/storefront/info", tags: ["Admin"], responses: { 200: json("Store information", infoSchema) } })

export const putStorefrontInfoRoute = createRoute({
  method: "put",
  path: "/storefront/info",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: infoSchema } } } },
  responses: { 200: json("Saved", infoSchema), 400: errorResponse("Invalid social link") },
})

export const getStorefrontSeoRoute = createRoute({ method: "get", path: "/storefront/seo", tags: ["Admin"], responses: { 200: json("Store SEO", seoSchema) } })

export const putStorefrontSeoRoute = createRoute({
  method: "put",
  path: "/storefront/seo",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: seoSchema } } } },
  responses: { 200: json("Saved", seoSchema) },
})
