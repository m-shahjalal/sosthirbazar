import { categoryHref } from "@/lib/category-tree";
import { categoryNodes, type NavNode } from "@/lib/nav-nodes";
import type { HomeConfig, NavCategory } from "@/lib/storefront-api";

/** With nothing configured the bar shows this many top-level categories, so it never overflows. */
export const FALLBACK_NAV_MAX = 6;

function find(tree: NavCategory[], id: string): NavCategory | undefined {
  for (const node of tree) {
    if (node.id === id) return node;
    const inner = find(node.children, id);
    if (inner) return inner;
  }
  return undefined;
}

/**
 * The header and mobile drawer items: the categories the admin picked (Storefront builder, navigation card), in order and
 * with both languages. Each opens its subcategories from the category tree when it has any. Without a pick, the top-level
 * categories stand in.
 */
export function buildHeaderNav(picked: HomeConfig["nav"], tree: NavCategory[]): NavNode[] {
  if (picked.length === 0) return categoryNodes(tree.slice(0, FALLBACK_NAV_MAX));
  return picked.map((row) => {
    const node = find(tree, row.id);
    return {
      key: `category:${row.id}`,
      label: { bn: row.name, en: row.nameEn },
      href: categoryHref(node?.slug ?? row.slug),
      badge: null,
      count: node?.productCount ?? null,
      children: categoryNodes(node?.children ?? []),
    };
  });
}
