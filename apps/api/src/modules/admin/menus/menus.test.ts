import { beforeEach, describe, expect, it } from "vitest"

import { createTestEnv } from "../../../test-support/d1"
import { AppError } from "../../../lib/app-errors"
import { readAdminMenu, saveMenu, searchLinkTargets } from "./admin-menu"
import { effectiveText, readPublicMenu } from "./public-menu"
import { flattenInput, type MenuItemInput, validateMenuTree } from "./validation"

const item = (labelBn: string, extra: Partial<MenuItemInput> = {}): MenuItemInput => ({
  labelBn,
  linkType: "url",
  url: "/x",
  isVisible: true,
  showInBottomNav: false,
  children: [],
  ...extra,
})

function failure(run: () => unknown): { status: number; code: string } | null {
  try {
    run()
  } catch (error) {
    if (error instanceof AppError) return { status: error.status, code: error.code }
    throw error
  }
  return null
}

describe("validateMenuTree", () => {
  it("accepts three levels and flattens depth first with parents before children", () => {
    const tree = [item("a", { children: [item("a1", { children: [item("a11")] }), item("a2")] }), item("b")]
    expect(failure(() => validateMenuTree("main", tree))).toBeNull()
    expect(flattenInput(tree).map((f) => [f.item.labelBn, f.parentIndex, f.depth, f.sort])).toEqual([
      ["a", null, 1, 0],
      ["a1", 0, 2, 0],
      ["a11", 1, 3, 0],
      ["a2", 0, 2, 1],
      ["b", null, 1, 1],
    ])
  })

  it("refuses a fourth level", () => {
    const tree = [item("a", { children: [item("b", { children: [item("c", { children: [item("d")] })] })] })]
    expect(failure(() => validateMenuTree("main", tree))).toEqual({ status: 400, code: "MENU_TOO_DEEP" })
  })

  it("refuses more than 60 items and more than 8 top level items in main (footer may have more)", () => {
    const many = Array.from({ length: 61 }, (_, i) => item(`i${i}`))
    expect(failure(() => validateMenuTree("footer", many))).toEqual({ status: 400, code: "MENU_TOO_MANY_ITEMS" })
    const nine = Array.from({ length: 9 }, (_, i) => item(`i${i}`))
    expect(failure(() => validateMenuTree("main", nine))).toEqual({ status: 400, code: "MENU_TOO_MANY_TOP" })
    expect(failure(() => validateMenuTree("footer", nine))).toBeNull()
    expect(failure(() => validateMenuTree("main", nine.slice(0, 8)))).toBeNull()
  })

  it("allows one bottom nav item, only in main", () => {
    expect(failure(() => validateMenuTree("main", [item("a", { showInBottomNav: true }), item("b", { showInBottomNav: true })]))).toEqual({ status: 400, code: "MENU_BOTTOM_NAV_LIMIT" })
    expect(failure(() => validateMenuTree("main", [item("a", { showInBottomNav: true })]))).toBeNull()
    expect(failure(() => validateMenuTree("footer", [item("a", { showInBottomNav: true })]))).toEqual({ status: 400, code: "MENU_BOTTOM_NAV_LIMIT" })
  })

  it("checks the link shape of every type", () => {
    const bad = (extra: Partial<MenuItemInput>) => failure(() => validateMenuTree("main", [item("a", extra)]))
    expect(bad({ linkType: "category", url: null, targetId: null })).toEqual({ status: 400, code: "BAD_REQUEST" })
    expect(bad({ linkType: "category", url: "/x", targetId: "c1" })).toEqual({ status: 400, code: "BAD_REQUEST" })
    expect(bad({ linkType: "category", url: null, targetId: "c1" })).toBeNull()
    expect(bad({ linkType: "page", url: null, pageKey: null })).toEqual({ status: 400, code: "BAD_REQUEST" })
    expect(bad({ linkType: "page", url: null, pageKey: "track" })).toBeNull()
    expect(bad({ linkType: "url", url: "javascript:alert(1)" })).toEqual({ status: 400, code: "BAD_REQUEST" })
    expect(bad({ linkType: "url", url: "//evil.example" })).toEqual({ status: 400, code: "BAD_REQUEST" })
    expect(bad({ linkType: "url", url: "http://plain.example" })).toEqual({ status: 400, code: "BAD_REQUEST" })
    expect(bad({ linkType: "url", url: "https://ok.example/a" })).toBeNull()
    expect(bad({ linkType: "url", url: null })).toEqual({ status: 400, code: "BAD_REQUEST" })
  })

  it("refuses duplicate ids", () => {
    expect(failure(() => validateMenuTree("main", [item("a", { id: "x" }), item("b", { id: "x" })]))).toEqual({ status: 400, code: "MENU_DUPLICATE_ID" })
  })
})

describe("effectiveText", () => {
  it("falls back to Bangla when English is empty", () => {
    expect(effectiveText({ bn: "ফল", en: "Fruit" }, "en")).toBe("Fruit")
    expect(effectiveText({ bn: "ফল", en: null }, "en")).toBe("ফল")
    expect(effectiveText({ bn: "ফল", en: "  " }, "en")).toBe("ফল")
    expect(effectiveText({ bn: "ফল", en: "Fruit" }, "bn")).toBe("ফল")
  })
})

describe("menus on a real database", () => {
  let env: ReturnType<typeof createTestEnv>
  const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)
  const one = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).all(...params)[0] as Record<string, unknown>

  beforeEach(() => {
    env = createTestEnv()
    sql("INSERT INTO categories (id, name, slug, name_en) VALUES ('veg', 'সবজি', 'vegetables', 'Vegetables')")
    sql("INSERT INTO categories (id, parent_id, name, slug) VALUES ('leaf', 'veg', 'শাক', 'leafy')")
    sql("INSERT INTO categories (id, name, slug) VALUES ('empty', 'খালি', 'empty')")
    sql("INSERT INTO categories (id, name, slug, status) VALUES ('old', 'পুরনো', 'old', 'archived')")
    sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
    sql("INSERT INTO products (id, category_id, name) VALUES ('p1', 'leaf', 'Spinach')")
    sql("INSERT INTO storefront_products (id, product_id, slug, status) VALUES ('sp1', 'p1', 'spinach', 'published')")
    sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, stock_quantity, status) VALUES ('v1', 'p1', 'SKU1', 'u1', 1, 5000, 10, 'active')")
    sql("INSERT INTO products (id, category_id, name) VALUES ('p2', 'leaf', 'Draft')")
    sql("INSERT INTO storefront_products (id, product_id, slug, status) VALUES ('sp2', 'p2', 'draft', 'draft')")
    sql("INSERT INTO collections (id, slug, title_bn, kind, default_sort, status) VALUES ('col-active', 'deals', 'ডিল', 'automated', 'newest', 'active')")
    sql("INSERT INTO collections (id, slug, title_bn, kind, default_sort, status) VALUES ('col-draft', 'later', 'পরে', 'automated', 'newest', 'draft')")
    sql("INSERT INTO collections (id, slug, title_bn, kind, default_sort, status, starts_on) VALUES ('col-future', 'soon', 'শীঘ্রই', 'automated', 'newest', 'active', '2099-01-01')")
  })

  const load = () => readAdminMenu(env.db, "main")
  const save = (items: MenuItemInput[], base?: string) => load().then((menu) => saveMenu(env.db, env.d1, "main", { baseUpdatedAt: base ?? menu.updatedAt, items }))

  it("saves a nested tree, keeps ids and returns it in order", async () => {
    const saved = await save([item("A", { children: [item("A1", { linkType: "category", url: null, targetId: "veg" })] }), item("B", { linkType: "page", url: null, pageKey: "contact" })])
    expect(saved.items.map((i) => i.labelBn)).toEqual(["A", "B"])
    expect(saved.items[0]?.children.map((i) => i.labelBn)).toEqual(["A1"])
    const id = saved.items[0]?.id ?? ""
    const again = await save([item("B2", { id: saved.items[1]?.id, linkType: "page", url: null, pageKey: "contact" }), item("A", { id, children: saved.items[0]?.children.map((c) => item(c.labelBn, { id: c.id, linkType: "category", url: null, targetId: "veg" })) ?? [] })])
    expect(again.items.map((i) => i.labelBn)).toEqual(["B2", "A"])
    expect(again.items[1]?.id).toBe(id)
    expect(again.items[0]?.id).toBe(saved.items[1]?.id)
  })

  it("answers STALE_MENU when the token is old, and changes nothing", async () => {
    const first = await load()
    await save([item("one")])
    let error: unknown
    try {
      await saveMenu(env.db, env.d1, "main", { baseUpdatedAt: first.updatedAt, items: [item("two")] })
    } catch (caught) {
      error = caught
    }
    expect(error).toMatchObject({ status: 409, code: "STALE_MENU" })
    expect((await load()).items.map((i) => i.labelBn)).toEqual(["one"])
  })

  it("rejects a target that does not exist and leaves the menu as it was", async () => {
    await save([item("keep")])
    await expect(save([item("bad", { linkType: "category", url: null, targetId: "nope" })])).rejects.toMatchObject({ status: 400, code: "MENU_TARGET_MISSING" })
    expect((await load()).items.map((i) => i.labelBn)).toEqual(["keep"])
  })

  it("rejects depth 4 before touching the database", async () => {
    await expect(save([item("a", { children: [item("b", { children: [item("c", { children: [item("d")] })] })] })])).rejects.toMatchObject({ status: 400, code: "MENU_TOO_DEEP" })
  })

  it("warns on items whose target would not show", async () => {
    const saved = await save([
      item("cat ok", { linkType: "category", url: null, targetId: "veg" }),
      item("cat empty", { linkType: "category", url: null, targetId: "empty" }),
      item("cat archived", { linkType: "category", url: null, targetId: "old" }),
      item("col ok", { linkType: "collection", url: null, targetId: "col-active" }),
      item("col draft", { linkType: "collection", url: null, targetId: "col-draft" }),
      item("col future", { linkType: "collection", url: null, targetId: "col-future" }),
      item("prod ok", { linkType: "product", url: null, targetId: "p1" }),
      item("prod draft", { linkType: "product", url: null, targetId: "p2" }),
    ])
    expect(saved.items.map((i) => [i.labelBn, i.warnings])).toEqual([
      ["cat ok", []],
      ["cat empty", ["TARGET_EMPTY"]],
      ["cat archived", ["TARGET_HIDDEN"]],
      ["col ok", []],
      ["col draft", ["TARGET_HIDDEN"]],
      ["col future", ["TARGET_SCHEDULED_OUT"]],
      ["prod ok", []],
      ["prod draft", ["TARGET_HIDDEN"]],
    ])
    expect(saved.items[0]?.target).toEqual({ id: "veg", label: "সবজি" })
  })

  it("serves only visible, resolvable items with resolved links, and a hidden parent takes its children", async () => {
    await save([
      item("shown", { linkType: "category", url: null, targetId: "veg", badgeBn: "নতুন", badgeEn: "New", children: [item("leafy", { linkType: "category", url: null, targetId: "leaf" })] }),
      item("hidden", { isVisible: false, children: [item("child of hidden")] }),
      item("empty cat", { linkType: "category", url: null, targetId: "empty", children: [item("child of empty")] }),
      item("page", { linkType: "page", url: null, pageKey: "track" }),
      item("product", { linkType: "product", url: null, targetId: "p1" }),
      item("deals", { linkType: "collection", url: null, targetId: "col-active" }),
      item("draft", { linkType: "collection", url: null, targetId: "col-draft" }),
    ])
    const menu = await readPublicMenu(env.db, "main")
    expect(menu.items.map((i) => [i.label.bn, i.href])).toEqual([
      ["shown", "/products?category=vegetables"],
      ["page", "/track"],
      ["product", "/product/spinach"],
      ["deals", "/collections/deals"],
    ])
    expect(menu.items[0]?.badge).toEqual({ bn: "নতুন", en: "New" })
    expect(menu.items[0]?.children.map((c) => c.href)).toEqual(["/products?category=leafy"])
    expect(menu.collectionIds).toContain("col-active")
  })

  it("lets the footer menu start with its Track order item", async () => {
    const footer = await readPublicMenu(env.db, "footer")
    expect(footer.items.map((i) => [i.label.en, i.href])).toEqual([["Track order", "/track"]])
  })

  it("searches link targets by name", async () => {
    expect((await searchLinkTargets(env.db, "category", "সবজি")).map((r) => r.id)).toEqual(["veg"])
    expect((await searchLinkTargets(env.db, "category", "vegetables")).map((r) => r.id)).toEqual(["veg"])
    expect((await searchLinkTargets(env.db, "product", "spin")).map((r) => r.id)).toEqual(["p1"])
    expect((await searchLinkTargets(env.db, "collection", "ডিল")).map((r) => r.id)).toEqual(["col-active"])
    expect(await searchLinkTargets(env.db, "product", "100%_")).toEqual([])
    expect((await searchLinkTargets(env.db, "collection", "")).length).toBe(3)
  })

  it("lets a target that no menu uses be deleted", async () => {
    await save([item("x", { linkType: "category", url: null, targetId: "veg" })])
    expect(() => sql("DELETE FROM categories WHERE id = 'empty'")).not.toThrow()
    expect(one("SELECT count(*) AS n FROM menu_items").n).toBe(2)
  })
})
