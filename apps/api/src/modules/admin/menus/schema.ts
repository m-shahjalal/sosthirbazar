import { createRoute, z } from "@hono/zod-openapi"

import { menuLinkTypes, menuPageKeys } from "../../../database/schema"
import { errorResponse } from "../../../lib/http-schemas"
import type { AdminMenuItem } from "./admin-menu"
import { handleSchema, saveMenuSchema } from "./validation"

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

export const getMenusRoute = createRoute({
  method: "get",
  path: "/menus",
  tags: ["Admin"],
  responses: {
    200: {
      description: "The menus with their item counts",
      content: { "application/json": { schema: z.object({ rows: z.array(z.object({ id: z.string(), handle: handleSchema, title: z.string(), itemCount: z.number(), updatedAt: z.string() })) }) } },
    },
  },
})

export const getMenusLinkTargetsRoute = createRoute({
  method: "get",
  path: "/menus/link-targets",
  tags: ["Admin"],
  request: { query: z.object({ type: z.enum(["collection", "category", "product"]), q: z.string().trim().max(100).optional() }) },
  responses: {
    200: { description: "Targets matching the search, at most 20", content: { "application/json": { schema: z.object({ rows: z.array(z.object({ id: z.string(), label: z.string() })) }) } } },
  },
})

export const getMenusByHandleRoute = createRoute({
  method: "get",
  path: "/menus/{handle}",
  tags: ["Admin"],
  request: { params: z.object({ handle: handleSchema }) },
  responses: { 200: { description: "The menu as a tree, with a warning on each item whose target does not show", content: { "application/json": { schema: menuSchema } } }, 404: errorResponse("Unknown menu") },
})

export const putMenusByHandleRoute = createRoute({
  method: "put",
  path: "/menus/{handle}",
  tags: ["Admin"],
  request: { params: z.object({ handle: handleSchema }), body: { content: { "application/json": { schema: saveMenuSchema } } } },
  responses: {
    200: { description: "The saved menu", content: { "application/json": { schema: savedSchema } } },
    400: errorResponse("Too deep, too many items, a bad link or a target that does not exist"),
    409: errorResponse("STALE_MENU: the menu changed since it was loaded"),
  },
})
