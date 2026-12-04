import { z } from "@hono/zod-openapi"

import { type MenuHandle, menuHandles, type MenuLinkType, menuLinkTypes, type MenuPageKey, menuPageKeys } from "../../../database/schema"
import { BadRequestError } from "../../../lib/app-errors"

export const MENU_LIMITS = { depth: 3, items: 60, mainTopLevel: 8, label: 40, badge: 12, title: 60 } as const

/** Where each static page lives on the storefront. */
export const PAGE_HREF: Record<MenuPageKey, string> = {
  contact: "/contact",
  delivery_policy: "/policies/delivery",
  return_policy: "/policies/return",
  track: "/track",
}

export type MenuWarning = "TARGET_MISSING" | "TARGET_HIDDEN" | "TARGET_EMPTY" | "TARGET_SCHEDULED_OUT"

/* ------------------------------------------------------------------ Input */

const text = (max: number) => z.string().trim().max(max)

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

export interface MenuItemInput {
  id?: string | undefined
  labelBn: string
  labelEn?: string | null | undefined
  badgeBn?: string | null | undefined
  badgeEn?: string | null | undefined
  linkType: MenuLinkType
  /** Collection, category or product id. */
  targetId?: string | null | undefined
  pageKey?: MenuPageKey | null | undefined
  url?: string | null | undefined
  isVisible: boolean
  showInBottomNav: boolean
  children: MenuItemInput[]
}

export const menuItemInputSchema: z.ZodType<MenuItemInput> = z.lazy(() =>
  z.object({
    id: z.string().min(1).max(64).optional(),
    labelBn: text(MENU_LIMITS.label).min(1),
    labelEn: optionalText(MENU_LIMITS.label),
    badgeBn: optionalText(MENU_LIMITS.badge),
    badgeEn: optionalText(MENU_LIMITS.badge),
    linkType: z.enum(menuLinkTypes),
    targetId: z.string().min(1).max(64).nullable().optional(),
    pageKey: z.enum(menuPageKeys).nullable().optional(),
    url: z.string().trim().max(300).nullable().optional(),
    isVisible: z.boolean(),
    showInBottomNav: z.boolean(),
    children: z.array(menuItemInputSchema).max(MENU_LIMITS.items),
  }),
)

export const saveMenuSchema = z.object({
  baseUpdatedAt: z.string().min(1),
  title: text(MENU_LIMITS.title).min(1).optional(),
  items: z.array(menuItemInputSchema).max(MENU_LIMITS.items),
})

export const handleSchema = z.enum(menuHandles)

/* ------------------------------------------------------------------ Validation */

export const blank = (value: string | null | undefined) => (value === undefined || value === null || value.trim() === "" ? null : value.trim())

/** A path on this site or an https URL. Never `//host`, `javascript:` or `http:`. */
export const isSafeUrl = (value: string) => value.length <= 300 && ((value.startsWith("/") && !value.startsWith("//")) || value.startsWith("https://"))

/** The link column that must be set for a type, and nothing else. */
function linkProblem(item: MenuItemInput): string | null {
  const target = blank(item.targetId)
  const page = item.pageKey ?? null
  const url = blank(item.url)
  switch (item.linkType) {
    case "collection":
    case "category":
    case "product":
      return target && !page && !url ? null : `A ${item.linkType} link needs a target and nothing else`
    case "page":
      return page && !target && !url ? null : "A page link needs a page and nothing else"
    case "url":
      return url && isSafeUrl(url) && !target && !page ? null : "A URL link needs a path on this site or an https address"
  }
}

export interface FlatMenuItem {
  item: MenuItemInput
  parentIndex: number | null
  depth: number
  sort: number
}

export function flattenInput(items: readonly MenuItemInput[]): FlatMenuItem[] {
  const out: FlatMenuItem[] = []
  const walk = (list: readonly MenuItemInput[], parentIndex: number | null, depth: number) => {
    list.forEach((item, sort) => {
      const index = out.length
      out.push({ item, parentIndex, depth, sort })
      walk(item.children, index, depth + 1)
    })
  }
  walk(items, null, 1)
  return out
}

/** Throws a 400 with a stable code for the first rule the tree breaks. */
export function validateMenuTree(handle: MenuHandle, items: readonly MenuItemInput[]): FlatMenuItem[] {
  const flat = flattenInput(items)
  if (flat.length > MENU_LIMITS.items) throw new BadRequestError(`A menu has at most ${MENU_LIMITS.items} items`, "MENU_TOO_MANY_ITEMS")
  if (flat.some((entry) => entry.depth > MENU_LIMITS.depth)) throw new BadRequestError(`A menu has at most ${MENU_LIMITS.depth} levels`, "MENU_TOO_DEEP")
  if (handle === "main" && items.length > MENU_LIMITS.mainTopLevel) {
    throw new BadRequestError(`The main menu has at most ${MENU_LIMITS.mainTopLevel} top level items`, "MENU_TOO_MANY_TOP")
  }
  const bottom = flat.filter((entry) => entry.item.showInBottomNav)
  if (bottom.length > 1) throw new BadRequestError("Only one item can be the bottom navigation item", "MENU_BOTTOM_NAV_LIMIT")
  if (bottom.length === 1 && handle !== "main") throw new BadRequestError("Only the main menu has a bottom navigation item", "MENU_BOTTOM_NAV_LIMIT")
  const seen = new Set<string>()
  for (const [position, { item }] of flat.entries()) {
    if (item.id) {
      if (seen.has(item.id)) throw new BadRequestError("Two items have the same id", "MENU_DUPLICATE_ID", { itemIndex: position })
      seen.add(item.id)
    }
    const problem = linkProblem(item)
    if (problem) throw new BadRequestError(problem, "BAD_REQUEST", { itemIndex: position })
  }
  return flat
}

/* ------------------------------------------------------------------ Resolution of targets */
