import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { purgeTags, withWarnings } from "../../../lib/cache-purge"
import { listAdminMenus, readAdminMenu, saveMenu, searchLinkTargets } from "./admin-menu"
import type { AppEnv } from "../../../lib/types"
import { getMenusByHandleRoute, getMenusLinkTargetsRoute, getMenusRoute, putMenusByHandleRoute } from "./schema"

export const menusRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getMenusRoute, async (c) => c.json({ rows: await listAdminMenus(createDb(c.env.DB)) }, 200),)
  .openapi(getMenusLinkTargetsRoute, async (c) => {
      const { type, q } = c.req.valid("query")
      return c.json({ rows: await searchLinkTargets(createDb(c.env.DB), type, q ?? "") }, 200)
    },)
  .openapi(getMenusByHandleRoute, async (c) => c.json(await readAdminMenu(createDb(c.env.DB), c.req.valid("param").handle), 200),)
  .openapi(putMenusByHandleRoute, async (c) => {
      const { handle } = c.req.valid("param")
      const saved = await saveMenu(createDb(c.env.DB), c.env.DB, handle, c.req.valid("json"))
      const warnings = await purgeTags(c, [`menu:${handle}`])
      return c.json({ ...saved, ...withWarnings(warnings) }, 200)
    },)
