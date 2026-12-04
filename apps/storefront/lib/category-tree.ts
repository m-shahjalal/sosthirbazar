import type { NavCategory } from "@/lib/storefront-api";

/** The listing link of a category: the category is a filter of /products, by slug at any depth. */
export const categoryHref = (slug: string) => `/products?category=${encodeURIComponent(slug)}`;

/** The node with this slug and the nodes leading to it, root first. */
export function findCategory(tree: NavCategory[], slug: string): { node: NavCategory; trail: NavCategory[] } | null {
  for (const node of tree) {
    if (node.slug === slug) return { node, trail: [node] };
    const inner = findCategory(node.children, slug);
    if (inner) return { node: inner.node, trail: [node, ...inner.trail] };
  }
  return null;
}

export const toCrumbs = (trail: NavCategory[]) => trail.map((n) => ({ name: n.name, href: categoryHref(n.slug) }));
