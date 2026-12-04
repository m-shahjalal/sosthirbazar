import { beforeEach, describe, expect, it } from "vitest"

import worker from "../../../index"
import { createTestEnv } from "../../../test-support/d1"

let env: ReturnType<typeof createTestEnv>
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return worker.fetch(
    new Request(`http://api.test${path}`, {
      method: "POST",
      headers: { origin: "http://localhost:3000", "content-type": "application/json", "x-rate-limit-bypass": "bypass", ...headers },
      body: JSON.stringify(body),
    }),
    { DB: env.d1, BUCKET: {}, BETTER_AUTH_SECRET: "x".repeat(40), RATE_LIMIT_BYPASS_TOKEN: "bypass" } as never,
    ctx,
  )
}

beforeEach(() => {
  env = createTestEnv()
  env.sqlite.exec(`
    INSERT INTO discounts (id, code, name, type, value, min_order_amount, status) VALUES ('d1', 'SAVE10', 'Save', 'fixed', 1000, 123400, 'active');
    INSERT INTO delivery_zones (id, name, delivery_fee, free_delivery_threshold, status) VALUES ('z1', 'Uttara', 6000, 100000, 'active');
    INSERT INTO categories (id, name, slug) VALUES ('c1', 'Cat', 'cat');
    INSERT INTO payment_methods (code, kind, name_bn, name_en, enabled) VALUES ('cod', 'cod', 'ক্যাশ অন ডেলিভারি', 'Cash on delivery', 1);
    INSERT INTO products (id, category_id, name, status) VALUES ('p1', 'c1', 'Rice', 'active');
    INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor) VALUES ('u1', 'weight', 'kg', 'কেজি', 'Kilogram', 'কেজি', 'kg', 1);
    INSERT INTO variants (id, product_id, sku, price, unit_id, stock_quantity) VALUES ('v1', 'p1', 'RICE-1', 10000, 'u1', 50);
  `)
})

describe("POST /storefront/discounts/validate", () => {
  it("answers a refused code with a stable reason and Bengali digits in the minimum order text", async () => {
    const res = await post("/storefront/discounts/validate", { code: "save10", subtotal: 500 })
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body).toMatchObject({ valid: false, reason: "MIN_ORDER_NOT_MET", minOrderAmount: 1234, message: "ন্যূনতম ৳১,২৩৪ অর্ডারে এই কোডটি প্রযোজ্য" })
  })

  it("tells an unknown code apart by reason", async () => {
    const body = (await (await post("/storefront/discounts/validate", { code: "NOPE", subtotal: 500 })).json()) as { reason: string }
    expect(body.reason).toBe("NOT_FOUND_OR_EXPIRED")
  })

  it("returns a clean 400 for a negative subtotal, not a Zod dump", async () => {
    const res = await post("/storefront/discounts/validate", { code: "SAVE10", subtotal: -5 })
    expect(res.status).toBe(400)
    const body = (await res.json()) as Record<string, unknown>
    expect(body).toMatchObject({ code: "VALIDATION_ERROR", error: "Invalid request", fields: ["subtotal"] })
    expect(body).not.toHaveProperty("success")
  })
})

describe("guest checkout and an existing customer", () => {
  const order = (name: string, key: string) =>
    post(
      "/storefront/orders",
      { customerName: name, customerPhone: "01712345678", deliveryZoneId: "z1", deliveryAddress: "House 1, Road 2", items: [{ variantId: "v1", quantity: 1 }] },
      { "idempotency-key": key },
    )
  const nameOf = () => (env.sqlite.prepare("SELECT name FROM customers WHERE phone = '+8801712345678'").all()[0] as { name: string }).name

  it("lets a guest's later order update the name", async () => {
    expect((await order("Rahim", "key-guest-first-00001")).status).toBe(201)
    expect((await order("Rahim Uddin", "key-guest-second-0002")).status).toBe(201)
    expect(nameOf()).toBe("Rahim Uddin")
  })

  it("keeps the name of a customer who has an account", async () => {
    expect((await order("Rahim", "key-account-first-001")).status).toBe(201)
    env.sqlite.exec("UPDATE customers SET account_created_at = '2026-12-01T00:00:00.000Z' WHERE phone = '+8801712345678'")
    expect((await order("Someone Else", "key-account-second-02")).status).toBe(201)
    expect(nameOf()).toBe("Rahim")
  })
})
