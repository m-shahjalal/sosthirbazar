import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { NotFoundError } from "../../../lib/app-errors"
import { readPublicMenu } from "../../admin/menus/public-menu"
import { handleSchema } from "../../admin/menus/validation"
import type { AppEnv } from "../../../lib/types"
import { indexCategories, ownVisibleCounts, readCategoryRows } from "../catalog/visibility"
import { getCategoriesTreeRoute, getMenusByHandleRoute, } from "./navigation-schema"
import { buildTree, localize } from "./navigation-service"

export const navigationRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getMenusByHandleRoute, async (c) => {
      const parsed = handleSchema.safeParse(c.req.valid("param").handle)
      if (!parsed.success) throw new NotFoundError("Menu not found")
      const handle = parsed.data
      const { lang: language } = c.req.valid("query")
      const menu = await readPublicMenu(createDb(c.env.DB), handle)
      c.set("cacheTags", [`menu:${handle}`, "category-tree", "catalog", ...menu.collectionIds.map((id) => `collection:${id}`)])
      return c.json({ handle: menu.handle, items: menu.items.map((item) => localize(item, language)) }, 200)
    },)
  .openapi(getCategoriesTreeRoute, async (c) => {
      const { depth, menuOnly, lang: language } = c.req.valid("query")
      const db = createDb(c.env.DB)
      const index = indexCategories(await readCategoryRows(db), await ownVisibleCounts(db))
      const nodes = buildTree(index, null, depth, language).filter((node) => menuOnly !== "true" || node.showInMenu)
      c.set("cacheTags", ["category-tree", "catalog"])
      return c.json({ nodes }, 200)
    },)
