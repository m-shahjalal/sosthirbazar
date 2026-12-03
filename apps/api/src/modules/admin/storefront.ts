import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import { createDb } from "../../database/client"
import { purgeTags, withWarnings } from "../../lib/cache-purge"
import {
  collectionInput,
  createCollection,
  deleteCollection,
  heroSchema,
  infoSchema,
  listCollectionProducts,
  listCollections,
  NAV_CATEGORIES_MAX,
  readHero,
  readInfo,
  readNav,
  readSeo,
  readStorefrontStats,
  reorderCollections,
  saveHero,
  saveInfo,
  saveNav,
  saveSeo,
  seoSchema,
  setCollectionProducts,
  updateCollection,
} from "../../lib/storefront-editor"
import { readStorefrontOverview } from "../../lib/storefront-analytics"
import type { AppEnv } from "../../lib/types"

/**
 * The admin Storefront page: `/admin/storefront/*` (hero, navigation, information, SEO, stats) and `/admin/collections/*`.
 * Reading needs `storefront.read`, every write `storefront.write` (auth/permissions.ts).
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const err = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })
const json = <T extends z.ZodTypeAny>(description: string, schema: T) => ({ description, content: { "application/json": { schema } } })
const series = z.array(z.object({ date: z.string(), value: z.number() }))
const pairSeries = z.array(z.object({ date: z.string(), value: z.number(), previousValue: z.number() }))
const idParam = z.object({ id: z.string() })

const navRow = z.object({ id: z.string(), name: z.string(), nameEn: z.string().nullable(), slug: z.string(), parentId: z.string().nullable() })
const navResult = z.object({ rows: z.array(navRow), max: z.number(), warnings: z.array(z.string()).optional() })
const collectionSchema = z.object({
  id: z.string(),
  slug: z.string(),
  titleBn: z.string(),
  titleEn: z.string().nullable(),
  type: z.enum(["featured", "seasonal", "manual"]),
  shuffle: z.boolean(),
  showOnHome: z.boolean(),
  status: z.enum(["draft", "active"]),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  sortOrder: z.number(),
  productCount: z.number(),
  visibleNow: z.boolean(),
})
const collectionProduct = z.object({ id: z.string(), name: z.string(), imageUrl: z.string().nullable(), categoryName: z.string() })

const HOME_TAGS = ["home", "catalog"]

export const storefrontAdminModule = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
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
    }),
    async (c) => c.json(await readStorefrontStats(createDb(c.env.DB)), 200),
  )
  .openapi(
    createRoute({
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
            }),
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
    }),
    async (c) => c.json(await readStorefrontOverview(createDb(c.env.DB), c.req.valid("query").days ?? 30), 200),
  )
  .openapi(createRoute({ method: "get", path: "/storefront/hero", tags: ["Admin"], responses: { 200: json("Hero and top badge", heroSchema) } }), async (c) => c.json(await readHero(createDb(c.env.DB)), 200))
  .openapi(
    createRoute({
      method: "put",
      path: "/storefront/hero",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: heroSchema } } } },
      responses: { 200: json("Saved", heroSchema.extend({ warnings: z.array(z.string()).optional() })) },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await saveHero(db, c.req.valid("json"))
      return c.json({ ...(await readHero(db)), ...withWarnings(await purgeTags(c, HOME_TAGS)) }, 200)
    },
  )
  .openapi(createRoute({ method: "get", path: "/storefront/nav", tags: ["Admin"], responses: { 200: json("Header navigation categories in order", navResult) } }), async (c) =>
    c.json({ rows: await readNav(createDb(c.env.DB)), max: NAV_CATEGORIES_MAX }, 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/storefront/nav",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: z.object({ categoryIds: z.array(z.string().min(1)) }) } } } },
      responses: { 200: json("Saved", navResult), 400: err("NAV_CATEGORIES_MAX, duplicate or unknown category") },
    }),
    async (c) => {
      const { categoryIds } = c.req.valid("json")
      const rows = await saveNav(createDb(c.env.DB), categoryIds)
      return c.json({ rows, max: NAV_CATEGORIES_MAX, ...withWarnings(await purgeTags(c, ["category-tree", ...HOME_TAGS])) }, 200)
    },
  )
  .openapi(createRoute({ method: "get", path: "/storefront/info", tags: ["Admin"], responses: { 200: json("Store information", infoSchema) } }), async (c) => c.json(await readInfo(createDb(c.env.DB)), 200))
  .openapi(
    createRoute({
      method: "put",
      path: "/storefront/info",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: infoSchema } } } },
      responses: { 200: json("Saved", infoSchema), 400: err("Invalid social link") },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await saveInfo(db, c.req.valid("json"))
      await purgeTags(c, HOME_TAGS)
      return c.json(await readInfo(db), 200)
    },
  )
  .openapi(createRoute({ method: "get", path: "/storefront/seo", tags: ["Admin"], responses: { 200: json("Store SEO", seoSchema) } }), async (c) => c.json(await readSeo(createDb(c.env.DB)), 200))
  .openapi(
    createRoute({
      method: "put",
      path: "/storefront/seo",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: seoSchema } } } },
      responses: { 200: json("Saved", seoSchema) },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await saveSeo(db, c.req.valid("json"))
      return c.json(await readSeo(db), 200)
    },
  )
  // Collections. "order" is registered before "{id}" so it is never read as an id.
  .openapi(createRoute({ method: "get", path: "/collections", tags: ["Admin"], responses: { 200: json("Collections in display order", z.object({ rows: z.array(collectionSchema) })) } }), async (c) =>
    c.json({ rows: await listCollections(createDb(c.env.DB)) }, 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/collections/order",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: z.object({ ids: z.array(z.string()) }) } } } },
      responses: { 200: json("Reordered", z.object({ rows: z.array(collectionSchema) })), 409: err("COLLECTIONS_STALE") },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await reorderCollections(db, c.req.valid("json").ids)
      await purgeTags(c, HOME_TAGS)
      return c.json({ rows: await listCollections(db) }, 200)
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/collections",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: collectionInput } } } },
      responses: { 201: json("Created", collectionSchema), 409: err("COLLECTION_SLUG_TAKEN") },
    }),
    async (c) => {
      const created = await createCollection(createDb(c.env.DB), c.req.valid("json"))
      await purgeTags(c, HOME_TAGS)
      return c.json(created, 201)
    },
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/collections/{id}",
      tags: ["Admin"],
      request: { params: idParam, body: { content: { "application/json": { schema: collectionInput.partial() } } } },
      responses: { 200: json("Saved", collectionSchema), 404: err("Not found") },
    }),
    async (c) => {
      const saved = await updateCollection(createDb(c.env.DB), c.req.valid("param").id, c.req.valid("json"))
      await purgeTags(c, [`collection:${saved.id}`, ...HOME_TAGS])
      return c.json(saved, 200)
    },
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/collections/{id}",
      tags: ["Admin"],
      request: { params: idParam },
      responses: { 200: json("Deleted", z.object({ ok: z.boolean() })), 409: err("COLLECTION_IN_USE") },
    }),
    async (c) => {
      const { id } = c.req.valid("param")
      await deleteCollection(createDb(c.env.DB), id)
      await purgeTags(c, [`collection:${id}`, ...HOME_TAGS])
      return c.json({ ok: true }, 200)
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/collections/{id}/products",
      tags: ["Admin"],
      request: { params: idParam },
      responses: { 200: json("Products in collection order", z.object({ rows: z.array(collectionProduct) })), 404: err("Not found") },
    }),
    async (c) => c.json({ rows: await listCollectionProducts(createDb(c.env.DB), c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/collections/{id}/products",
      tags: ["Admin"],
      request: { params: idParam, body: { content: { "application/json": { schema: z.object({ productIds: z.array(z.string()) }) } } } },
      responses: { 200: json("Saved", z.object({ rows: z.array(collectionProduct) })), 400: err("Unknown, duplicate or too many products") },
    }),
    async (c) => {
      const { id } = c.req.valid("param")
      const rows = await setCollectionProducts(createDb(c.env.DB), id, c.req.valid("json").productIds)
      await purgeTags(c, [`collection:${id}`, ...HOME_TAGS])
      return c.json({ rows }, 200)
    },
  )
