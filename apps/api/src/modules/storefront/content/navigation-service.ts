import { effectiveText, type PublicMenuItem } from "../../admin/menus/public-menu"
import type { CategoryIndex, CategoryNodeRow } from "../catalog/visibility"
import { type CategoryNodeOut, type MenuItemOut } from "./navigation-schema"

export function localize(item: PublicMenuItem, language: "bn" | "en" | undefined): MenuItemOut {
  return {
    ...item,
    label: language ? effectiveText(item.label, language) : item.label,
    badge: item.badge ? (language ? effectiveText(item.badge, language) : item.badge) : null,
    children: item.children.map((child) => localize(child, language)),
  }
}

/** Active nodes with at least one visible product (in themselves or below), down to `depth` levels. */
export function buildTree(index: CategoryIndex, parent: string | null, depth: number, language: "bn" | "en" | undefined): CategoryNodeOut[] {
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
