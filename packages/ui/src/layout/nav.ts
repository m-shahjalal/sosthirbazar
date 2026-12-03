import type { ComponentType, ReactElement, ReactNode } from "react";
import { SIDEBAR_COOKIE_NAME } from "../elements/sidebar";

/** DOM props handed to a link renderer; spread them on the element you return. */
export type LinkProps = React.ComponentProps<"a">;

/** Lets the app supply its router link without `@sosthirbazar/ui` importing a router. */
export type LinkRenderer<T> = (item: T, props: LinkProps) => ReactElement;

type NavItemBase = {
  id: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  badge?: ReactNode;
  /** Permission required to see this item. Hidden unless `can(permission) === true`. */
  permission?: string;
};

/** A link, or a collapsible parent. A parent with an `href` is also a link to that page. */
export type NavItem = NavItemBase &
  ({ href: string; children?: undefined } | { href?: string; children: readonly NavItem[] });

export type NavGroup = {
  id: string;
  label?: string;
  items: readonly NavItem[];
};

export type NavConfig = readonly NavGroup[];

export type CanFn = (permission: string) => boolean | undefined;

function visible(item: NavItem, can: CanFn | undefined): boolean {
  if (item.permission === undefined) return true;
  return can?.(item.permission) === true;
}

function filterItems(items: readonly NavItem[], can: CanFn | undefined): NavItem[] {
  const result: NavItem[] = [];
  for (const item of items) {
    if (!visible(item, can)) continue;
    if (item.children === undefined) {
      result.push(item);
      continue;
    }
    const children = filterItems(item.children, can);
    if (children.length > 0) result.push({ ...item, children });
  }
  return result;
}

/** Removes items the user may not see (anything but `true` hides) and empty groups. */
export function filterNav(config: NavConfig, can: CanFn | undefined): NavGroup[] {
  const groups: NavGroup[] = [];
  for (const group of config) {
    const items = filterItems(group.items, can);
    if (items.length > 0) groups.push({ ...group, items });
  }
  return groups;
}

function normalize(path: string): string {
  const clean = path.split(/[?#]/)[0] ?? "";
  const trimmed = clean.length > 1 ? clean.replace(/\/+$/, "") : clean;
  return trimmed === "" ? "/" : trimmed;
}

function matches(href: string, path: string): boolean {
  const base = normalize(href);
  if (base === "/") return path === "/";
  return path === base || path.startsWith(`${base}/`);
}

/** Every navigable item: leaves, and parents that also have their own `href`. */
function* linkable(items: readonly NavItem[]): Generator<NavItem & { href: string }> {
  for (const item of items) {
    if (item.href !== undefined) yield { ...item, href: item.href };
    if (item.children !== undefined) yield* linkable(item.children);
  }
}

/** Id of the single best (longest segment-prefix) match for the path, if any. */
export function findActiveId(config: NavConfig, currentPath: string): string | undefined {
  const path = normalize(currentPath);
  let best: { id: string; length: number } | undefined;
  for (const group of config) {
    for (const leaf of linkable(group.items)) {
      if (!matches(leaf.href, path)) continue;
      const length = normalize(leaf.href).length;
      if (best === undefined || length > best.length) best = { id: leaf.id, length };
    }
  }
  return best?.id;
}

/** True when the item or any descendant has the given id. */
export function containsId(item: NavItem, id: string | undefined): boolean {
  if (id === undefined) return false;
  if (item.id === id) return true;
  return item.children?.some((child) => containsId(child, id)) ?? false;
}

/** Reads the sidebar open state from a `Cookie` header or `document.cookie` string. */
export function readSidebarOpen(
  cookie: string | null | undefined,
  name: string = SIDEBAR_COOKIE_NAME,
): boolean | undefined {
  // The same name as the sidebar writes, so that the saved state is found.
  for (const part of (cookie ?? "").split(";")) {
    const [key, value] = part.trim().split("=");
    if (key === name && (value === "true" || value === "false")) return value === "true";
  }
  return undefined;
}
