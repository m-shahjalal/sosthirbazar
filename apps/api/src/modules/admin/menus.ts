import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import { createDb } from "../../database/client"
import { menuLinkTypes, menuPageKeys } from "../../database/schema"
import { purgeTags, withWarnings } from "../../lib/cache-purge"
import { handleSchema, listAdminMenus, readAdminMenu, saveMenu, saveMenuSchema, searchLinkTargets, type AdminMenuItem } from "../../lib/menus"
import type { AppEnv } from "../../lib/types"

/**
 * Menus in the admin (`storefront.read` to look, `storefront.write` to save; see auth/permissions.ts). A save replaces the
 * whole tree in one D1 batch and purges the edge cache tag of that menu.
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })

const warningSchema = z.enum(["TARGET_MISSING", "TARGET_HIDDEN", "TARGET_EMPTY", "TARGET_SCHEDULED_OUT"])

const adminItemSchema: z.ZodType<AdminMenuItem> = z.lazy(() =>
  z.object({
    id: z.string(),
    labelBn: z.string(),
    labelEn: z.string().nullable(),
    badgeBn: z.string().nullable(),
    badgeEn: z.string().nullable(),
    linkType: z.enum(menuLinkTypes),
    target: z.union([z.object({ id: z.string(), label: z.string() }), z.object({ pageKey: z.enum(menuPageKeys) }), z.object({ url: z.string() })]),
    isVisible: z.boolean(),
    showInBottomNav: z.boolean(),
    warnings: z.array(warningSchema),
    children: z.array(adminItemSchema),
  }),
)

const menuSchema = z.object({
  id: z.string(),
  handle: handleSchema,
  title: z.string(),
  updatedAt: z.string(),
  items: z.array(adminItemSchema),
})

const savedSchema = menuSchema.extend({ warnings: z.array(z.string()).optional() })

export const menusModule = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
      method: "get",
      path: "/menus",
      tags: ["Admin"],
      responses: {
        200: {
          description: "The menus with their item counts",
          content: { "application/json": { schema: z.object({ rows: z.array(z.object({ id: z.string(), handle: handleSchema, title: z.string(), itemCount: z.number(), updatedAt: z.string() })) }) } },
        },
      },
    }),
    async (c) => c.json({ rows: await listAdminMenus(createDb(c.env.DB)) }, 200),
  )
  // Registered before /menus/{handle} so that "link-targets" is never read as a handle.
  .openapi(
    createRoute({
      method: "get",
      path: "/menus/link-targets",
      tags: ["Admin"],
      request: { query: z.object({ type: z.enum(["collection", "category", "product"]), q: z.string().trim().max(100).optional() }) },
      responses: {
        200: { description: "Targets matching the search, at most 20", content: { "application/json": { schema: z.object({ rows: z.array(z.object({ id: z.string(), label: z.string() })) }) } } },
      },
    }),
    async (c) => {
      const { type, q } = c.req.valid("query")
      return c.json({ rows: await searchLinkTargets(createDb(c.env.DB), type, q ?? "") }, 200)
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/menus/{handle}",
      tags: ["Admin"],
      request: { params: z.object({ handle: handleSchema }) },
      responses: { 200: { description: "The menu as a tree, with a warning on each item whose target does not show", content: { "application/json": { schema: menuSchema } } }, 404: errorResponse("Unknown menu") },
    }),
    async (c) => c.json(await readAdminMenu(createDb(c.env.DB), c.req.valid("param").handle), 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/menus/{handle}",
      tags: ["Admin"],
      request: { params: z.object({ handle: handleSchema }), body: { content: { "application/json": { schema: saveMenuSchema } } } },
      responses: {
        200: { description: "The saved menu", content: { "application/json": { schema: savedSchema } } },
        400: errorResponse("Too deep, too many items, a bad link or a target that does not exist"),
        409: errorResponse("STALE_MENU: the menu changed since it was loaded"),
      },
    }),
    async (c) => {
      const { handle } = c.req.valid("param")
      const saved = await saveMenu(createDb(c.env.DB), c.env.DB, handle, c.req.valid("json"))
      const warnings = await purgeTags(c, [`menu:${handle}`])
      return c.json({ ...saved, ...withWarnings(warnings) }, 200)
    },
  )
