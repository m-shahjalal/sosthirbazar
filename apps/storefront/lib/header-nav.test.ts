import { describe, expect, it } from "vitest";

import { buildHeaderNav } from "./header-nav";
import type { NavCategory } from "./storefront-api";

const cat = (id: string, path: string, children: NavCategory[] = []): NavCategory => ({
  id,
  slug: path.split("/").pop() ?? path,
  path,
  name: { bn: `bn-${id}`, en: `en-${id}` },
  imageUrl: null,
  showInMenu: true,
  sortOrder: 0,
  productCount: 3,
  children,
});
const tree = [cat("a", "a", [cat("a1", "a/a1")]), cat("b", "b")];

describe("buildHeaderNav", () => {
  it("uses the picked categories in their order, with the admin's names and children from the tree", () => {
    const nav = buildHeaderNav([{ id: "b", name: "বি", nameEn: "Bee", slug: "b", parentId: null, path: "b" }, { id: "a", name: "এ", nameEn: null, slug: "a", parentId: null, path: "a" }], tree);
    expect(nav.map((n) => n.href)).toEqual(["/products?category=b", "/products?category=a"]);
    expect(nav[0]?.label).toEqual({ bn: "বি", en: "Bee" });
    expect(nav[1]?.children.map((c) => c.href)).toEqual(["/products?category=a1"]);
  });
  it("keeps a picked category that is missing from the tree, without children", () => {
    const nav = buildHeaderNav([{ id: "z", name: "জেড", nameEn: null, slug: "z", parentId: null, path: "z" }], tree);
    expect(nav).toHaveLength(1);
    expect(nav[0]?.children).toEqual([]);
  });
  it("falls back to top-level categories when nothing is picked", () => {
    expect(buildHeaderNav([], tree).map((n) => n.href)).toEqual(["/products?category=a", "/products?category=b"]);
    expect(buildHeaderNav([], Array.from({ length: 9 }, (_, i) => cat(`c${i}`, `c${i}`)))).toHaveLength(6);
  });
});
