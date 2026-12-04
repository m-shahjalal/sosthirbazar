import { categoryHref } from "@/lib/category-tree";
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
    href: categoryHref(category.slug),
    badge: null,
    count: category.productCount,
    children: categoryNodes(category.children),
  }));
}

export function menuNodes(items: NavMenuItem[]): NavNode[] {
  return items.map((item) => ({
    key: `item:${item.id}`,
    label: item.label,
    href: legacyHref(item.href),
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

/** Admin-entered links from before the listing moved (`/c/<path>`, `/c`) point at the new /products page directly. */
export function legacyHref(href: string): string {
  const collection = /^\/collections\/([^/?#]+)\/?$/.exec(href);
  if (collection) return `/products?collection=${collection[1]}`;
  const match = /^\/c(?:\/([^?#]*))?(\?[^#]*)?$/.exec(href);
  if (!match) return href;
  const slug = decodeURIComponent((match[1] ?? "").split("/").filter(Boolean).pop() ?? "");
  const query = new URLSearchParams(match[2] ?? "");
  if (slug) query.set("category", slug);
  const text = query.toString();
  return text ? `/products?${text}` : "/products";
}
