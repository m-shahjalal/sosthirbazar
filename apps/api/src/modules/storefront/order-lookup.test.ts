import { beforeEach, describe, expect, it } from "vitest"

import worker from "../../index"
import { createTestEnv } from "../../test-support/d1"

/**
 * Guest order tracking (`/track` on the storefront) uses GET /storefront/orders/{orderNumber}?phone=. Whatever the reason a
 * lookup fails (unknown number, wrong phone, malformed phone) the answer is the same 404 with the same body, the lookup is
 * rate limited per client, and nothing about it may be cached.
 */

let env: ReturnType<typeof createTestEnv> & Record<string, unknown>
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext

function request(path: string, headers: Record<string, string> = {}) {
  return worker.fetch(new Request(`http://api.test${path}`, { headers: { origin: "http://localhost:3000", ...headers } }), { DB: env.d1, BUCKET: {}, BETTER_AUTH_SECRET: "x".repeat(40), RATE_LIMIT_BYPASS_TOKEN: "bypass" } as never, ctx)
}

const lookup = (number: string, phone: string, headers?: Record<string, string>) => request(`/storefront/orders/${encodeURIComponent(number)}?phone=${encodeURIComponent(phone)}`, headers)
const bypass = { "x-rate-limit-bypass": "bypass" }

async function summary(res: Response) {
  const body = (await res.json()) as Record<string, unknown>
  const { requestId: _requestId, ...rest } = body
  return { status: res.status, body: rest, cache: res.headers.get("Cache-Control") }
}

beforeEach(() => {
  env = Object.assign(createTestEnv(), {})
  env.sqlite
    .prepare("INSERT INTO orders (id, order_number, customer_name, customer_phone, order_status, delivery_fee, shipping_address_snapshot) VALUES ('o1', 'BG-261203-RK9H8G', 'Rahim', '+8801712345678', 'pending', 6000, 'House 1')")
    .run()
  env.sqlite
    .prepare("INSERT INTO orders (id, order_number, customer_name, customer_phone, order_status, delivery_fee, shipping_address_snapshot) VALUES ('o2', 'SB-261204-AB12CD', 'Karim', '+8801812345678', 'pending', 6000, 'House 2')")
    .run()
})

describe("order lookup", () => {
  it("returns each item's variantId and productId so a customer can order again", async () => {
    const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)
    sql("INSERT INTO categories (id, name, slug) VALUES ('c', 'Rice', 'rice')")
    sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
    sql("INSERT INTO products (id, category_id, name) VALUES ('p1', 'c', 'Rice')")
    sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, stock_quantity, low_stock_threshold, status) VALUES ('v1', 'p1', 'SKU-1', 'u1', 1, 1000, 10, 5, 'active')")
    sql("INSERT INTO order_items (id, order_id, variant_id, product_name, unit_label, quantity, unit_price) VALUES ('i1', 'o1', 'v1', 'Rice', '1 pc', 2, 1000)")
    const res = await lookup("BG-261203-RK9H8G", "01712345678", bypass)
    const body = (await res.json()) as { items: Array<{ id: string; variantId: string; productId: string }> }
    expect(body.items).toEqual([expect.objectContaining({ id: "i1", variantId: "v1", productId: "p1" })])
  })

  it("returns the order for the right number and phone, uppercased and in any phone format, with no-store", async () => {
    for (const [number, phone] of [
      ["BG-261203-RK9H8G", "01712345678"],
      ["bg-261203-rk9h8g", "+8801712345678"],
      [" BG-261203-RK9H8G ", "০১৭১২৩৪৫৬৭৮"],
    ] as const) {
      const res = await lookup(number, phone, bypass)
      expect(res.status).toBe(200)
      expect(res.headers.get("Cache-Control")).toBe("private, no-store")
      expect(((await res.json()) as { orderNumber: string }).orderNumber).toBe("BG-261203-RK9H8G")
    }
  })

  it("finds a new SB- number as well as an old BG- one", async () => {
    const res = await lookup("sb-261204-ab12cd", "01812345678", bypass)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { orderNumber: string }).orderNumber).toBe("SB-261204-AB12CD")
  })

  it("answers an unknown order, a wrong phone and a malformed phone with the same status, body and headers", async () => {
    const cases = [
      await summary(await lookup("BG-000000-NOTHING", "01712345678", bypass)),
      await summary(await lookup("BG-261203-RK9H8G", "01812345678", bypass)),
      await summary(await lookup("BG-261203-RK9H8G", "not a phone", bypass)),
      await summary(await lookup("BG-261203-RK9H8G", "", bypass)),
      await summary(await lookup("BG-261203-RK9H8G", "0171234", bypass)),
    ]
    for (const result of cases) {
      expect(result.status).toBe(404)
      expect(result.body).toEqual({ error: "Order not found", code: "NOT_FOUND" })
      expect(result.cache).toBe("private, no-store")
    }
  })

  it("is rate limited per client: the 21st lookup in a window answers 429 with Retry-After and no-store", async () => {
    const ip = { "cf-connecting-ip": "203.0.113.9" }
    let last: Response | null = null
    for (let i = 0; i < 21; i++) last = await lookup("BG-000000-NOTHING", "01712345678", ip)
    expect(last?.status).toBe(429)
    expect(Number(last?.headers.get("Retry-After"))).toBeGreaterThan(0)
    expect(last?.headers.get("Cache-Control")).toBe("private, no-store")
    expect(((await last?.json()) as { code: string } | undefined)?.code).toBe("RATE_LIMITED")
    // Another client has its own window.
    expect((await lookup("BG-000000-NOTHING", "01712345678", { "cf-connecting-ip": "203.0.113.10" })).status).toBe(404)
  })
})
