import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import { createDb } from "../../database/client"
import { NotFoundError } from "../../lib/app-errors"
import { menuLinkTypes } from "../../database/schema"
import { handleSchema, readPublicMenu, type PublicMenuItem, effectiveText } from "../../lib/menus"
import type { AppEnv } from "../../lib/types"
import { indexCategories, ownVisibleCounts, readCategoryRows, type CategoryIndex, type CategoryNodeRow } from "../../lib/visibility"

/**
 * Public navigation: the two menus and the category tree. Both are cached at the edge (middleware/cache.ts) under the tags
 * they declare, and an admin save purges those tags. They answer with both languages unless `?lang=bn|en` asks for one.
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const lang = z.enum(["bn", "en"]).optional()

const text = z.object({ bn: z.string(), en: z.string().nullable() })
const label = z.union([z.string(), text])

interface MenuItemOut {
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

function localize(item: PublicMenuItem, language: "bn" | "en" | undefined): MenuItemOut {
  return {
    ...item,
    label: language ? effectiveText(item.label, language) : item.label,
    badge: item.badge ? (language ? effectiveText(item.badge, language) : item.badge) : null,
    children: item.children.map((child) => localize(child, language)),
  }
}

interface CategoryNodeOut {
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

/** Active nodes with at least one visible product (in themselves or below), down to `depth` levels. */
function buildTree(index: CategoryIndex, parent: string | null, depth: number, language: "bn" | "en" | undefined): CategoryNodeOut[] {
  if (depth < 1) return []
  return (index.children.get(parent) ?? [])
    .filter((row: CategoryNodeRow) => index.isLive(row.id) && index.count(row.id) > 0)
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      path: index.pathOf(row.id),
      name: language ? (language === "en" ? row.nameEn?.trim() || row.name : row.name) : { bn: row.name, en: row.nameEn },
      imageUrl: row.coverImage,
      showInMenu: row.showInMenu,
      sortOrder: row.sortOrder,
      productCount: index.count(row.id),
      children: buildTree(index, row.id, depth - 1, language),
    }))
}

export const navigationModule = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
      method: "get",
      path: "/menus/{handle}",
      tags: ["Storefront"],
      request: { params: z.object({ handle: z.string() }), query: z.object({ lang }) },
      responses: {
        200: { description: "The menu with every target resolved. Hidden and unresolvable items are left out.", content: { "application/json": { schema: z.object({ handle: handleSchema, items: z.array(menuItemSchema) }) } } },
        404: { description: "Unknown handle", content: { "application/json": { schema: errorSchema } } },
      },
    }),
    async (c) => {
      const parsed = handleSchema.safeParse(c.req.valid("param").handle)
      if (!parsed.success) throw new NotFoundError("Menu not found")
      const handle = parsed.data
      const { lang: language } = c.req.valid("query")
      const menu = await readPublicMenu(createDb(c.env.DB), handle)
      c.set("cacheTags", [`menu:${handle}`, "category-tree", "catalog", ...menu.collectionIds.map((id) => `collection:${id}`)])
      return c.json({ handle: menu.handle, items: menu.items.map((item) => localize(item, language)) }, 200)
    },
  )
  .openapi(
    createRoute({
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
    }),
    async (c) => {
      const { depth, menuOnly, lang: language } = c.req.valid("query")
      const db = createDb(c.env.DB)
      const index = indexCategories(await readCategoryRows(db), await ownVisibleCounts(db))
      const nodes = buildTree(index, null, depth, language).filter((node) => menuOnly !== "true" || node.showInMenu)
      c.set("cacheTags", ["category-tree", "catalog"])
      return c.json({ nodes }, 200)
    },
  )
