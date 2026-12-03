import { type BilingualText, type NavCategory, type NavMenuItem } from "@/lib/storefront-api";

/** One entry of a menu or category tree, in the shape the mega menu, drawer and footer share. */
export interface NavNode {
  key: string;
  label: BilingualText;
  href: string;
  badge: BilingualText | null;
  /** Products in a category, descendants included. */
  count: number | null;
  children: NavNode[];
}

export function categoryNodes(categories: NavCategory[]): NavNode[] {
  return categories.map((category) => ({
    key: `category:${category.id}`,
    label: category.name,
    href: `/c/${category.path}`,
    badge: null,
    count: category.productCount,
    children: categoryNodes(category.children),
  }));
}

export function menuNodes(items: NavMenuItem[]): NavNode[] {
  return items.map((item) => ({
    key: `item:${item.id}`,
    label: item.label,
    href: item.href,
    badge: item.badge,
    count: null,
    children: menuNodes(item.children),
  }));
}

/** An external link leaves the shop: it opens as a plain anchor, never through the client router. */
export const isExternal = (href: string) => /^https?:\/\//i.test(href);

/** The menu item flagged for the bottom navigation (Offers), if the admin set one. */
export function bottomNavItem(items: NavMenuItem[]): NavMenuItem | null {
  for (const item of items) {
    if (item.showInBottomNav) return item;
    const nested = bottomNavItem(item.children);
    if (nested) return nested;
  }
  return null;
}
