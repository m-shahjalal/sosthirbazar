import { createRoute, z } from "@hono/zod-openapi"

import { menuLinkTypes } from "../../../database/schema"
import { errorSchema } from "../../../lib/http-schemas"
import { handleSchema } from "../../admin/menus/validation"

export const lang = z.enum(["bn", "en"]).optional()

const text = z.object({ bn: z.string(), en: z.string().nullable() })

export const label = z.union([z.string(), text])

export interface MenuItemOut {
  id: string
  label: string | { bn: string; en: string | null }
  badge: string | { bn: string; en: string | null } | null
  href: string
  linkType: (typeof menuLinkTypes)[number]
  showInBottomNav: boolean
  children: MenuItemOut[]
}

const menuItemSchema: z.ZodType<MenuItemOut> = z.lazy(() =>
  z.object({
    id: z.string(),
    label,
    badge: label.nullable(),
    href: z.string(),
    linkType: z.enum(menuLinkTypes),
    showInBottomNav: z.boolean(),
    children: z.array(menuItemSchema),
  }),
)

export interface CategoryNodeOut {
  id: string
  slug: string
  path: string
  name: string | { bn: string; en: string | null }
  imageUrl: string | null
  showInMenu: boolean
  sortOrder: number
  productCount: number
  children: CategoryNodeOut[]
}

const categoryNodeSchema: z.ZodType<CategoryNodeOut> = z.lazy(() =>
  z.object({
    id: z.string(),
    slug: z.string(),
    path: z.string(),
    name: label,
    imageUrl: z.string().nullable(),
    showInMenu: z.boolean(),
    sortOrder: z.number(),
    productCount: z.number(),
    children: z.array(categoryNodeSchema),
  }),
)

export const getMenusByHandleRoute = createRoute({
  method: "get",
  path: "/menus/{handle}",
  tags: ["Storefront"],
  request: { params: z.object({ handle: z.string() }), query: z.object({ lang }) },
  responses: {
    200: { description: "The menu with every target resolved. Hidden and unresolvable items are left out.", content: { "application/json": { schema: z.object({ handle: handleSchema, items: z.array(menuItemSchema) }) } } },
    404: { description: "Unknown handle", content: { "application/json": { schema: errorSchema } } },
  },
})

export const getCategoriesTreeRoute = createRoute({
  method: "get",
  path: "/categories/tree",
  tags: ["Storefront"],
  request: {
    query: z.object({
      depth: z.coerce.number().int().min(1).max(3).default(3),
      menuOnly: z.enum(["true", "false"]).optional(),
      lang,
    }),
  },
  responses: { 200: { description: "Categories with products, three levels at most. Product counts include descendants.", content: { "application/json": { schema: z.object({ nodes: z.array(categoryNodeSchema) }) } } } },
})
