import { beforeEach, describe, expect, it, vi } from "vitest"

import { descendantIds, pageCount } from "./catalog/listing"
import worker from "../../index"
import { createTestEnv } from "../../test-support/d1"

let env: ReturnType<typeof createTestEnv>
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
const get = (path: string) =>
  worker.fetch(new Request(`http://api.test${path}`, { headers: { origin: "http://localhost:3000" } }), { DB: env.d1, BUCKET: {}, BETTER_AUTH_SECRET: "x".repeat(40), RATE_LIMIT_BYPASS_TOKEN: "bypass" } as never, ctx)
type Body = { products: { name: string; slug: string }[]; total: number; page: number; pageSize: number; pageCount: number }
const list = async (query: string) => {
  const res = await get(`/storefront/products${query}`)
  expect(res.status).toBe(200)
  return (await res.json()) as Body
}

beforeEach(() => {
  // The edge cache is a Workers API: a miss every time here.
  vi.stubGlobal("caches", { default: { match: async () => undefined, put: async () => undefined } })
  env = createTestEnv()
  const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)
  sql("INSERT INTO categories (id, name, slug) VALUES ('root', 'Grocery', 'grocery')")
  sql("INSERT INTO categories (id, parent_id, name, slug) VALUES ('kid', 'root', 'Rice', 'rice')")
  sql("INSERT INTO categories (id, name, slug) VALUES ('other', 'Other', 'other')")
  sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
  const rows = [
    ["p1", "root", "Tomato", 1000, null],
    ["p2", "kid", "Basmati Rice", 3000, 4000],
    ["p3", "kid", "Miniket Rice", 2000, null],
    ["p4", "other", "Soap", 500, 900],
  ] as const
  for (const [id, cat, name, price, compare] of rows) {
    sql("INSERT INTO products (id, category_id, name) VALUES (?, ?, ?)", id, cat, name)
    sql("INSERT INTO storefront_products (id, product_id, slug, status) VALUES (?, ?, ?, 'published')", `s${id}`, id, `slug-${id}`)
    sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, compare_at_price, stock_quantity, low_stock_threshold, status) VALUES (?, ?, ?, 'u1', 1, ?, ?, 10, 5, 'active')", `v${id}`, id, `SKU-${id}`, price, compare)
  }
  sql("INSERT INTO products (id, category_id, name) VALUES ('draft', 'root', 'Hidden')")
  sql("INSERT INTO storefront_products (id, product_id, slug, status) VALUES ('sd', 'draft', 'slug-draft', 'draft')")
})

describe("GET /storefront/products", () => {
  it("lists published products with totals", async () => {
    const body = await list("?sort=price_asc")
    expect(body.products.map((p) => p.slug)).toEqual(["slug-p4", "slug-p1", "slug-p3", "slug-p2"])
    expect(body).toMatchObject({ total: 4, page: 1, pageSize: 24, pageCount: 1 })
  })
  it("includes descendants of a category", async () => {
    expect((await list("?category=grocery&sort=price_desc")).products.map((p) => p.slug)).toEqual(["slug-p2", "slug-p3", "slug-p1"])
    expect((await list("?category=rice")).total).toBe(2)
  })
  it("answers an unknown category with an empty page", async () => {
    expect(await list("?category=nope")).toMatchObject({ total: 0, pageCount: 1, products: [] })
  })
  it("filters deals and sorts by saving", async () => {
    expect((await list("?deals=true&sort=discount")).products.map((p) => p.slug)).toEqual(["slug-p2", "slug-p4"])
  })
  it("searches by word prefix", async () => {
    expect((await list("?q=rice")).products.map((p) => p.slug).sort()).toEqual(["slug-p2", "slug-p3"])
    expect((await list("?q=toma")).total).toBe(1)
    expect((await list('?q=%22%20OR%20x')).total).toBe(0)
  })
  it("narrows to given slugs", async () => {
    expect((await list("?slugs=slug-p1,slug-p4,slug-draft,nope&sort=price_asc")).products.map((p) => p.slug)).toEqual(["slug-p4", "slug-p1"])
    expect((await list("?slugs=")).total).toBe(0)
  })
  it("filters by price range in taka on the lowest variant price", async () => {
    expect((await list("?price_min=15&sort=price_asc")).products.map((p) => p.slug)).toEqual(["slug-p3", "slug-p2"])
    expect((await list("?price_max=10&sort=price_asc")).products.map((p) => p.slug)).toEqual(["slug-p4", "slug-p1"])
    expect((await list("?price_min=10&price_max=20")).products.map((p) => p.slug).sort()).toEqual(["slug-p1", "slug-p3"])
  })
  it("filters by stock", async () => {
    env.sqlite.prepare("UPDATE variants SET stock_quantity = 0 WHERE id = 'vp1'").run()
    expect((await list("?in_stock=1")).total).toBe(3)
    expect((await list("")).total).toBe(4)
  })
  it("filters by collection slug", async () => {
    const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)
    sql("INSERT INTO collections (id, slug, title_bn, kind, default_sort, status) VALUES ('c1', 'deals', 'ডিল', 'manual', 'manual', 'active')")
    sql("INSERT INTO collection_products (collection_id, product_id, position) VALUES ('c1', 'p2', 0)")
    expect((await list("?collection=deals")).products.map((p) => p.slug)).toEqual(["slug-p2"])
    expect((await list("?collection=nope")).total).toBe(0)
  })
  it("paginates", async () => {
    const second = await list("?sort=price_asc&pageSize=3&page=2")
    expect(second).toMatchObject({ total: 4, page: 2, pageCount: 2 })
    expect(second.products.map((p) => p.slug)).toEqual(["slug-p2"])
    expect((await get("/storefront/products?pageSize=500")).status).toBe(400)
  })
})

describe("product listing helpers", () => {
  it("collects descendants and survives cycles", () => {
    const children = new Map<string | null, { id: string }[]>([["a", [{ id: "b" }]], ["b", [{ id: "c" }, { id: "a" }]]])
    expect(descendantIds(children, "a").sort()).toEqual(["a", "b", "c"])
    expect(descendantIds(new Map(), "z")).toEqual(["z"])
  })
  it("counts pages", () => {
    expect([pageCount(0, 24), pageCount(24, 24), pageCount(25, 24)]).toEqual([1, 1, 2])
  })
})
