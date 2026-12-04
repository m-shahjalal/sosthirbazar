import { beforeEach, describe, expect, it, vi } from "vitest"

import worker from "../../../index"
import { createTestEnv } from "../../../test-support/d1"

let env: ReturnType<typeof createTestEnv>
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
const get = (path: string) =>
  worker.fetch(new Request(`http://api.test${path}`, { headers: { origin: "http://localhost:3000" } }), { DB: env.d1, BUCKET: {}, BETTER_AUTH_SECRET: "x".repeat(40) } as never, ctx)

beforeEach(() => {
  vi.stubGlobal("caches", { default: { match: async () => undefined, put: async () => undefined } })
  env = createTestEnv()
  const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)
  sql("INSERT INTO categories (id, name, slug) VALUES ('c', 'Rice', 'rice')")
  sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
  for (let i = 1; i <= 14; i++) {
    sql("INSERT INTO products (id, category_id, name) VALUES (?, 'c', ?)", `p${i}`, `Rice ${i}`)
    sql("INSERT INTO storefront_products (id, product_id, slug, status) VALUES (?, ?, ?, 'published')", `s${i}`, `p${i}`, `slug-${i}`)
    sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, stock_quantity, low_stock_threshold, status) VALUES (?, ?, ?, 'u1', 1, 1000, 10, 5, 'active')", `v${i}`, `p${i}`, `SKU-${i}`)
  }
  sql("INSERT INTO collections (id, slug, title_bn, kind, default_sort, show_on_home, status) VALUES ('col', 'fresh', 'তাজা', 'manual', 'manual', 1, 'active')")
  for (let i = 1; i <= 14; i++) sql("INSERT INTO collection_products (collection_id, product_id, position) VALUES ('col', ?, ?)", `p${i}`, i)
  sql("INSERT INTO storefront_nav_categories (category_id, position) VALUES ('c', 0)")
})

describe("GET /storefront/home-config", () => {
  it("gives each home collection up to 12 product cards and category hrefs", async () => {
    const res = await get("/storefront/home-config")
    expect(res.status).toBe(200)
    const body = (await res.json()) as { collections: { productIds: string[]; products: { slug: string; name: string }[] }[]; nav: { href: string }[] }
    expect(body.collections[0]?.productIds).toHaveLength(14)
    expect(body.collections[0]?.products.map((p) => p.slug)).toEqual(body.collections[0]?.productIds.slice(0, 12).map((id) => `slug-${id.slice(1)}`))
    expect(body.collections[0]?.products[0]).toHaveProperty("priceFrom")
    expect(body.nav.map((n) => n.href)).toEqual(["/products?category=rice"])
  })
})
