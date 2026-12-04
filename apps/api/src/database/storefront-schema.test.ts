import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"

/**
 * The 006 triggers and CHECKs, tested on a real SQLite built from every migration in order (node:sqlite, no mocks).
 * Each rule is also enforced by the API; these tests prove the database refuses the write even when the API is bypassed.
 */
interface Statement {
  run: (...values: unknown[]) => unknown
  get: (...values: unknown[]) => Record<string, unknown> | undefined
  all: (...values: unknown[]) => Record<string, unknown>[]
}
interface Database {
  exec: (sql: string) => void
  prepare: (sql: string) => Statement
}

const sqliteModule = "node:sqlite"
const { DatabaseSync } = (await import(/* @vite-ignore */ sqliteModule)) as unknown as { DatabaseSync: new (path: string) => Database }

const migrations = join(import.meta.dirname, "../../migrations")

function freshDb(): Database {
  const db = new DatabaseSync(":memory:")
  db.exec("PRAGMA foreign_keys = ON")
  for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) db.exec(readFileSync(join(migrations, file), "utf8"))
  return db
}

let db: Database
let n = 0
const id = () => `id${++n}`

function category(slug: string, parentId: string | null = null, catId = id()) {
  db.prepare("INSERT INTO categories (id, parent_id, name, slug) VALUES (?, ?, ?, ?)").run(catId, parentId, slug, slug)
  return catId
}

function failure(run: () => unknown): string {
  try {
    run()
  } catch (error) {
    return (error as Error).message
  }
  return ""
}

beforeEach(() => {
  db = freshDb()
})

describe("category tree", () => {
  it("allows three levels and refuses a fourth on insert", () => {
    const a = category("a")
    const b = category("b", a)
    const c = category("c", b)
    expect(failure(() => category("d", c))).toContain("CATEGORY_TOO_DEEP")
  })

  it("refuses moves that would create depth 4 (node with children, node with grandchildren, parent at depth 3)", () => {
    const a = category("a")
    const b = category("b", a)
    const c = category("c", b)
    const x = category("x")
    const xc = category("xc", x)
    const y = category("y")
    const yc = category("yc", y)
    const ycc = category("ycc", yc)
    // x has a child and b is at depth 2: x would sit at depth 3 and xc at depth 4.
    expect(failure(() => db.prepare("UPDATE categories SET parent_id = ? WHERE id = ?").run(b, x))).toContain("CATEGORY_TOO_DEEP")
    // y has grandchildren: under any parent it reaches depth 4.
    expect(failure(() => db.prepare("UPDATE categories SET parent_id = ? WHERE id = ?").run(a, y))).toContain("CATEGORY_TOO_DEEP")
    // a leaf cannot go below depth 3.
    expect(failure(() => db.prepare("UPDATE categories SET parent_id = ? WHERE id = ?").run(c, xc))).toContain("CATEGORY_TOO_DEEP")
    // A leaf under depth 2 is fine.
    expect(failure(() => db.prepare("UPDATE categories SET parent_id = ? WHERE id = ?").run(b, xc))).toBe("")
    expect(ycc).toBeTruthy()
  })

  it("refuses a cycle (self, child, grandchild)", () => {
    const a = category("a")
    const b = category("b", a)
    const c = category("c", b)
    const move = (node: string, parent: string) => db.prepare("UPDATE categories SET parent_id = ? WHERE id = ?").run(parent, node)
    expect(failure(() => move(a, a))).toContain("CATEGORY_CYCLE")
    expect(failure(() => move(a, b))).toContain("CATEGORY_CYCLE")
    expect(failure(() => move(a, c))).toContain("CATEGORY_CYCLE")
  })

  it("refuses to delete a category that has children", () => {
    const a = category("a")
    category("b", a)
    expect(failure(() => db.prepare("DELETE FROM categories WHERE id = ?").run(a))).toContain("CATEGORY_HAS_CHILDREN")
  })

  it("refuses a slug that is in the history of another category, and a history row that equals a live slug", () => {
    const a = category("a")
    const b = category("b")
    db.prepare("UPDATE categories SET slug = 'a2' WHERE id = ?").run(a)
    db.prepare("INSERT INTO category_slug_history (slug, category_id) VALUES ('a', ?)").run(a)
    expect(failure(() => category("a"))).toContain("SLUG_TAKEN")
    expect(failure(() => db.prepare("UPDATE categories SET slug = 'a' WHERE id = ?").run(b))).toContain("SLUG_TAKEN")
    // The owner may return to its own former slug.
    expect(failure(() => db.prepare("UPDATE categories SET slug = 'a' WHERE id = ?").run(a))).toBe("")
    expect(failure(() => db.prepare("INSERT INTO category_slug_history (slug, category_id) VALUES ('b', ?)").run(a))).toContain("SLUG_TAKEN")
  })

  it("checks the new columns", () => {
    const a = category("a")
    expect(failure(() => db.prepare("UPDATE categories SET name_en = '' WHERE id = ?").run(a))).toContain("CHECK")
    expect(failure(() => db.prepare("UPDATE categories SET show_in_menu = 2 WHERE id = ?").run(a))).toContain("CHECK")
    expect(failure(() => db.prepare("UPDATE categories SET name_en = 'Fruit' WHERE id = ?").run(a))).toBe("")
  })
})

describe("menus", () => {
  const menuId = (handle: string) => String(db.prepare("SELECT id FROM menus WHERE handle = ?").get(handle)?.id)
  function item(menu: string, parent: string | null, label: string, extra: Record<string, unknown> = {}) {
    const itemId = id()
    const row = { link_type: "url", url: "/x", ...extra }
    const columns = ["id", "menu_id", "parent_id", "label_bn", ...Object.keys(row)]
    db.prepare(`INSERT INTO menu_items (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(itemId, menu, parent, label, ...Object.values(row))
    return itemId
  }

  it("seeds both menus, the footer Track order item and the home page", () => {
    expect(db.prepare("SELECT handle FROM menus ORDER BY handle").all().map((row) => row.handle)).toEqual(["footer", "main"])
    expect(db.prepare("SELECT label_en, link_type, page_key FROM menu_items WHERE menu_id = ?").all(menuId("footer"))).toEqual([{ label_en: "Track order", link_type: "page", page_key: "track" }])
    expect(db.prepare("SELECT key FROM pages").all()).toEqual([{ key: "home" }])
  })

  it("refuses depth 4 and a cycle", () => {
    const m = menuId("main")
    const a = item(m, null, "a")
    const b = item(m, a, "b")
    const c = item(m, b, "c")
    expect(failure(() => item(m, c, "d"))).toContain("MENU_TOO_DEEP")
    expect(failure(() => db.prepare("UPDATE menu_items SET parent_id = ? WHERE id = ?").run(c, a))).toContain("MENU_CYCLE")
  })

  it("refuses a parent from another menu", () => {
    const a = item(menuId("main"), null, "a")
    expect(failure(() => item(menuId("footer"), a, "b"))).toContain("MENU_PARENT_OTHER_MENU")
  })

  it("requires exactly the target column of the link type", () => {
    const m = menuId("main")
    const category1 = category("c1")
    expect(failure(() => item(m, null, "x", { link_type: "category", url: null, category_id: category1 }))).toBe("")
    expect(failure(() => item(m, null, "x", { link_type: "category", url: "/x", category_id: category1 }))).toContain("CHECK")
    expect(failure(() => item(m, null, "x", { link_type: "category", url: null }))).toContain("CHECK")
    expect(failure(() => item(m, null, "x", { link_type: "page", url: null, page_key: "nope" }))).toContain("CHECK")
    expect(failure(() => item(m, null, "x", { link_type: "url", url: "//evil.example" }))).toContain("CHECK")
    expect(failure(() => item(m, null, "x", { link_type: "url", url: "javascript:alert(1)" }))).toContain("CHECK")
    expect(failure(() => item(m, null, "x", { link_type: "url", url: "https://example.com/a" }))).toBe("")
  })

  it("allows one bottom nav item per menu", () => {
    const m = menuId("main")
    item(m, null, "offers", { show_in_bottom_nav: 1 })
    expect(failure(() => item(m, null, "second", { show_in_bottom_nav: 1 }))).toContain("UNIQUE")
    expect(failure(() => item(menuId("footer"), null, "other menu", { show_in_bottom_nav: 1 }))).toBe("")
  })

  it("restricts deleting a target that a menu item uses", () => {
    const cat = category("c1")
    item(menuId("main"), null, "x", { link_type: "category", url: null, category_id: cat })
    expect(failure(() => db.prepare("DELETE FROM categories WHERE id = ?").run(cat))).toContain("FOREIGN KEY")
  })

  it("deletes the subtree with its item", () => {
    const m = menuId("main")
    const a = item(m, null, "a")
    item(m, a, "b")
    db.prepare("DELETE FROM menu_items WHERE id = ?").run(a)
    expect(db.prepare("SELECT count(*) AS n FROM menu_items WHERE menu_id = ?").get(m)?.n).toBe(0)
  })
})

describe("collections and pages", () => {
  function collection(kind: "manual" | "automated", _extra: Record<string, unknown> = {}) {
    const collectionId = id()
    db.prepare("INSERT INTO collections (id, slug, title_bn, kind, default_sort) VALUES (?, ?, ?, ?, ?)").run(collectionId, collectionId, "c", kind, kind === "manual" ? "manual" : "newest")
    return collectionId
  }

  it("keeps the kind immutable", () => {
    const manual = collection("manual")
    expect(failure(() => db.prepare("UPDATE collections SET kind = 'automated', default_sort = 'newest' WHERE id = ?").run(manual))).toContain("COLLECTION_KIND_IMMUTABLE")
  })

  it("refuses a manual default sort on an automated collection and a reversed window", () => {
    expect(failure(() => db.prepare("INSERT INTO collections (id, slug, title_bn, kind, default_sort) VALUES ('z', 'z', 'z', 'automated', 'manual')").run())).toContain("CHECK")
    expect(failure(() => db.prepare("INSERT INTO collections (id, slug, title_bn, kind, default_sort, starts_on, ends_on) VALUES ('w', 'w', 'w', 'manual', 'manual', '2026-12-10', '2026-12-01')").run())).toContain("CHECK")
    expect(failure(() => db.prepare("INSERT INTO collections (id, slug, title_bn, kind, default_sort, starts_on) VALUES ('v', 'v', 'v', 'manual', 'manual', '2026-1-1')").run())).toContain("CHECK")
  })

  it("takes products only for manual and rules only for automated collections", () => {
    const manual = collection("manual")
    const automated = collection("automated")
    db.prepare("INSERT INTO categories (id, name, slug) VALUES ('pc', 'pc', 'pc')").run()
    db.prepare("INSERT INTO products (id, category_id, name) VALUES ('p1', 'pc', 'p')").run()
    expect(failure(() => db.prepare("INSERT INTO collection_products (collection_id, product_id, position) VALUES (?, 'p1', 0)").run(automated))).toContain("COLLECTION_NOT_MANUAL")
    expect(failure(() => db.prepare("INSERT INTO collection_products (collection_id, product_id, position) VALUES (?, 'p1', 0)").run(manual))).toBe("")
    expect(failure(() => db.prepare("INSERT INTO collection_rules (id, collection_id, field) VALUES ('r1', ?, 'in_stock')").run(manual))).toContain("COLLECTION_NOT_AUTOMATED")
    expect(failure(() => db.prepare("INSERT INTO collection_rules (id, collection_id, field) VALUES ('r2', ?, 'in_stock')").run(automated))).toBe("")
  })

  it("shapes rules per field", () => {
    const automated = collection("automated")
    const insert = (field: string, categoryId: string | null, intValue: number | null) => () =>
      db.prepare("INSERT INTO collection_rules (id, collection_id, field, category_id, int_value) VALUES (?, ?, ?, ?, ?)").run(id(), automated, field, categoryId, intValue)
    const cat = category("rc")
    expect(failure(insert("price_gte", null, 100))).toBe("")
    expect(failure(insert("price_gte", null, null))).toContain("CHECK")
    expect(failure(insert("price_gte", null, -1))).toContain("CHECK")
    expect(failure(insert("new_within_days", null, 366))).toContain("CHECK")
    expect(failure(insert("category", cat, null))).toBe("")
    expect(failure(insert("category", null, null))).toContain("CHECK")
    expect(failure(insert("in_stock", cat, null))).toContain("CHECK")
  })

  it("keeps published page versions immutable and unique per number", () => {
    const content = JSON.stringify({ schemaVersion: 1, sections: [] })
    db.prepare("INSERT INTO page_versions (id, page_key, version_no, content_json) VALUES ('v1', 'home', 1, ?)").run(content)
    expect(failure(() => db.prepare("UPDATE page_versions SET content_json = ? WHERE id = 'v1'").run(JSON.stringify({ schemaVersion: 1, sections: [{}] })))).toContain("PAGE_VERSION_IMMUTABLE")
    expect(failure(() => db.prepare("UPDATE page_versions SET note = 'x' WHERE id = 'v1'").run())).toBe("")
    expect(failure(() => db.prepare("INSERT INTO page_versions (id, page_key, version_no, content_json) VALUES ('v1b', 'home', 1, ?)").run(content))).toContain("UNIQUE")
    expect(failure(() => db.prepare("INSERT INTO page_versions (id, page_key, version_no, content_json) VALUES ('v2', 'home', 2, 'not json')").run())).toContain("CHECK")
    expect(failure(() => db.prepare("UPDATE pages SET draft_json = ? WHERE key = 'home'").run(content))).toContain("CHECK")
    expect(failure(() => db.prepare("UPDATE pages SET draft_json = ?, draft_base_version = 1 WHERE key = 'home'").run(content))).toBe("")
  })
})
