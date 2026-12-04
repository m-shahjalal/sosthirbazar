import type { Db } from "../../../database/client"
import type { MenuHandle, MenuLinkType } from "../../../database/schema"
import { menuByHandle, nest } from "./admin-menu"
import { type ItemRow, readItems, resolveTargets } from "./targets"

export interface PublicMenuItem {
  id: string
  label: { bn: string; en: string | null }
  badge: { bn: string; en: string | null } | null
  href: string
  linkType: MenuLinkType
  showInBottomNav: boolean
  children: PublicMenuItem[]
}

/** The visible, resolvable part of the menu. An omitted item takes its subtree with it. */
export async function readPublicMenu(db: Db, handle: MenuHandle): Promise<{ handle: MenuHandle; items: PublicMenuItem[]; collectionIds: string[] }> {
  const menu = await menuByHandle(db, handle)
  const rows = await readItems(db, menu.id)
  const resolved = await resolveTargets(db, rows)
  const items = nest<ItemRow, PublicMenuItem | null>(rows, (row, children) => {
    const info = resolved.get(row.id)
    if (!row.isVisible || !info || info.warnings.length > 0 || !info.href) return null
    return {
      id: row.id,
      label: { bn: row.labelBn, en: row.labelEn },
      badge: row.badgeBn || row.badgeEn ? { bn: row.badgeBn ?? row.badgeEn ?? "", en: row.badgeEn } : null,
      href: info.href,
      linkType: row.linkType,
      showInBottomNav: row.showInBottomNav,
      children: children.filter((child): child is PublicMenuItem => child !== null),
    }
  }).filter((item): item is PublicMenuItem => item !== null)
  return { handle: menu.handle, items, collectionIds: rows.flatMap((row) => (row.collectionId ? [row.collectionId] : [])) }
}

/** The text in the shop language: the English label falls back to the Bangla one. */
export function effectiveText(value: { bn: string; en: string | null }, lang: "bn" | "en"): string {
  return lang === "en" ? (value.en?.trim() || value.bn) : value.bn
}
