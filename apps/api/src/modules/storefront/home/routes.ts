import { OpenAPIHono } from "@hono/zod-openapi"

import { inArray } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { readPublicHomeConfig } from "../../admin/storefront/public-home-config"
import type { AppEnv } from "../../../lib/types"
import { storefrontProducts } from "../../../database/schema"
import { asCard, publishedProducts } from "../catalog/queries"
import { indexCategories, ownVisibleCounts, readCategoryRows } from "../catalog/visibility"
import { getHomeConfigRoute } from "./schema"

const HOME_COLLECTION_PRODUCTS = 12

export const homeRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getHomeConfigRoute, async (c) => {
    const db = createDb(c.env.DB)
    const config = await readPublicHomeConfig(db)
    // The header link of a picked category is `/products?category=<slug>`; a category that is archived is left out.
    const index = indexCategories(await readCategoryRows(db), await ownVisibleCounts(db))
    const nav = config.nav.filter((row) => index.isLive(row.id)).map((row) => ({ ...row, path: index.pathOf(row.id), href: `/products?category=${row.slug}` }))
    // Each home collection carries its product cards (same shape as /storefront/products rows), so the page needs no catalog fetch.
    const ids = [...new Set(config.collections.flatMap((collection) => collection.productIds.slice(0, HOME_COLLECTION_PRODUCTS)))]
    const cards = new Map((ids.length ? await publishedProducts(db, inArray(storefrontProducts.id, ids)) : []).map((row) => [row.id, asCard(row)]))
    const collections = config.collections.map((collection) => ({
      ...collection,
      products: collection.productIds.slice(0, HOME_COLLECTION_PRODUCTS).flatMap((id) => cards.get(id) ?? []),
    }))
    return c.json({ ...config, nav, collections, info: { ...config.info, social: config.info.social.filter((item) => item.url !== "") } }, 200)
  },)
