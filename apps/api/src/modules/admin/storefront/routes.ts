import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { purgeTags, withWarnings } from "../../../lib/cache-purge"
import { readHero, saveHero } from "./hero"
import { readSections, saveSections } from "./home-sections"
import { NAV_CATEGORIES_MAX, readNav, saveNav } from "./nav"
import { readInfo, readSeo, saveInfo, saveSeo } from "./store-info"
import type { AppEnv } from "../../../lib/types"
import { getStorefrontHeroRoute, getStorefrontInfoRoute, getStorefrontNavRoute, getStorefrontSectionsRoute, getStorefrontSeoRoute, HOME_TAGS, putStorefrontHeroRoute, putStorefrontInfoRoute, putStorefrontNavRoute, putStorefrontSectionsRoute, putStorefrontSeoRoute } from "./schema"

export const storefrontEditorRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getStorefrontHeroRoute, async (c) => c.json(await readHero(createDb(c.env.DB)), 200))
  .openapi(putStorefrontHeroRoute, async (c) => {
      const db = createDb(c.env.DB)
      await saveHero(db, c.req.valid("json"))
      return c.json({ ...(await readHero(db)), ...withWarnings(await purgeTags(c, HOME_TAGS)) }, 200)
    },)
  .openapi(getStorefrontSectionsRoute, async (c) => c.json(await readSections(createDb(c.env.DB)), 200))
  .openapi(putStorefrontSectionsRoute, async (c) => {
      const db = createDb(c.env.DB)
      await saveSections(db, c.req.valid("json"))
      return c.json({ ...(await readSections(db)), ...withWarnings(await purgeTags(c, HOME_TAGS)) }, 200)
    },)
  .openapi(getStorefrontNavRoute, async (c) =>
    c.json({ rows: await readNav(createDb(c.env.DB)), max: NAV_CATEGORIES_MAX }, 200),)
  .openapi(putStorefrontNavRoute, async (c) => {
      const { categoryIds } = c.req.valid("json")
      const rows = await saveNav(createDb(c.env.DB), categoryIds)
      return c.json({ rows, max: NAV_CATEGORIES_MAX, ...withWarnings(await purgeTags(c, ["category-tree", ...HOME_TAGS])) }, 200)
    },)
  .openapi(getStorefrontInfoRoute, async (c) => c.json(await readInfo(createDb(c.env.DB)), 200))
  .openapi(putStorefrontInfoRoute, async (c) => {
      const db = createDb(c.env.DB)
      await saveInfo(db, c.req.valid("json"))
      await purgeTags(c, HOME_TAGS)
      return c.json(await readInfo(db), 200)
    },)
  .openapi(getStorefrontSeoRoute, async (c) => c.json(await readSeo(createDb(c.env.DB)), 200))
  .openapi(putStorefrontSeoRoute, async (c) => {
      const db = createDb(c.env.DB)
      await saveSeo(db, c.req.valid("json"))
      return c.json(await readSeo(db), 200)
    },)
