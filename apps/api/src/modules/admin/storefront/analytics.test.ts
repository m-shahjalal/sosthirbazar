import { beforeEach, describe, expect, it } from "vitest"

import { createTestEnv } from "../../../test-support/d1"
import { pruneStorefrontAnalytics, recordStorefrontEvent } from "./analytics"
import { readStorefrontOverview } from "./overview"

describe("storefront analytics", () => {
  let env: ReturnType<typeof createTestEnv>
  const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)

  beforeEach(() => {
    env = createTestEnv()
    sql("INSERT INTO categories (id, name, slug) VALUES ('c1', 'Rice', 'rice')")
    sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
    sql("INSERT INTO products (id, category_id, name) VALUES ('p1', 'c1', 'Basmati Rice'), ('p2', 'c1', 'Miniket Rice')")
    sql("INSERT INTO storefront_products (id, product_id, slug, status, updated_at) VALUES ('sp1', 'p1', 'basmati', 'published', '2026-12-03T10:00:00.000Z'), ('sp2', 'p2', 'miniket', 'published', '2026-12-02T10:00:00.000Z')")
    sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, stock_quantity, low_stock_threshold, status) VALUES ('v1', 'p1', 'SKU-1', 'u1', 1, 10000, 20, 5, 'active'), ('v2', 'p2', 'SKU-2', 'u1', 1, 8000, 3, 5, 'active')")
    sql("INSERT INTO store_profile (id, name, hotline, address, updated_at) VALUES (1, 'Bagdad Fresh', '01700000000', 'Dhaka', '2026-12-03T11:00:00.000Z')")
  })

  it("records sessions, engagement events, traffic sources, bounce rate, and top products", async () => {
    const now = new Date("2026-12-03T12:00:00.000Z")

    // Visitor 1: multi-page session from social, 120 seconds long, views p1 and adds to cart
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_visitor1_a", visitorId: "vis_11111111", eventType: "page_view", source: "social", path: "/" },
      new Date("2026-12-03T10:00:00.000Z"),
    )
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_visitor1_a", visitorId: "vis_11111111", eventType: "page_view", source: "direct", path: "/product/basmati" },
      new Date("2026-12-03T10:02:00.000Z"),
    )
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_visitor1_a", visitorId: "vis_11111111", eventType: "product_view", source: "direct", productId: "p1", path: "/product/basmati" },
      new Date("2026-12-03T10:02:00.000Z"),
    )
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_visitor1_a", visitorId: "vis_11111111", eventType: "add_to_cart", source: "direct", productId: "p1", path: "/product/basmati" },
      new Date("2026-12-03T10:02:00.000Z"),
    )

    // Visitor 2: single-page bounce from direct
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_visitor2_a", visitorId: "vis_22222222", eventType: "page_view", source: "direct", path: "/" },
      new Date("2026-12-03T11:00:00.000Z"),
    )

    // Unknown product ID should not fail
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_visitor2_a", visitorId: "vis_22222222", eventType: "product_view", source: "direct", productId: "missing-prod", path: "/product/missing" },
      new Date("2026-12-03T11:00:10.000Z"),
    )

    // Previous period visitor (10 days ago, outside 7-day window)
    await recordStorefrontEvent(
      env.db,
      { sessionId: "sess_prev_1111", visitorId: "vis_prev_111", eventType: "page_view", source: "search", path: "/" },
      new Date("2026-11-23T10:00:00.000Z"),
    )

    // Storefront order in current period
    sql(
      "INSERT INTO customers (id, name, phone) VALUES ('cust1', 'Ayesha', '+8801711111111')",
    )
    sql(
      "INSERT INTO orders (id, order_number, channel, customer_id, customer_name, customer_phone, delivery_fee, discount_amount, payment_fee, order_status, placed_at) VALUES ('ord1', 'BG-1001', 'storefront', 'cust1', 'Ayesha', '+8801711111111', 5000, 0, 0, 'confirmed', '2026-12-03T11:30:00.000Z')",
    )
    sql(
      "INSERT INTO order_items (id, order_id, variant_id, product_name, variant_title, unit_label, quantity, unit_price, unit_cost) VALUES ('oi1', 'ord1', 'v1', 'Basmati Rice', '1 kg', '1 kg', 2, 10000, 7000)",
    )

    const overview = await readStorefrontOverview(env.db, 7, now)

    expect(overview.days).toBe(7)
    expect(overview.profile.storeName).toBe("Bagdad Fresh")
    expect(overview.profile.status).toBe("published")
    expect(overview.performance.visitors.total).toBe(2)
    expect(overview.performance.visitors.previous).toBe(1)
    expect(overview.performance.pageViews.total).toBe(3)
    expect(overview.performance.pageViews.previous).toBe(1)
    expect(overview.performance.addToCart.total).toBe(1)
    expect(overview.performance.orders.total).toBe(1)
    expect(overview.performance.conversionRate.value).toBe(50)

    expect(overview.engagement.productViews.total).toBe(2)
    expect(overview.engagement.bounceRate.value).toBe(50)
    expect(overview.engagement.avgSessionSeconds.value).toBe(65)

    // Traffic sources: initial source on sess_visitor1_a stayed 'social'
    const social = overview.trafficSources.find((s) => s.source === "social")
    const direct = overview.trafficSources.find((s) => s.source === "direct")
    expect(social).toEqual({ source: "social", visitors: 1, percentage: 50 })
    expect(direct).toEqual({ source: "direct", visitors: 1, percentage: 50 })

    // Top products
    expect(overview.topProducts[0]).toMatchObject({
      productId: "p1",
      name: "Basmati Rice",
      views: 1,
      addToCart: 1,
      units: 2,
    })

    // Health checks detect missing banner image
    const banner = overview.health.find((h) => h.key === "bannerImage")
    const profileCheck = overview.health.find((h) => h.key === "profileComplete")
    expect(banner?.ok).toBe(false)
    expect(profileCheck?.ok).toBe(true)

    // Activities include order and published products
    expect(overview.activities.some((a) => a.type === "order_placed" && a.title === "BG-1001")).toBe(true)
    expect(overview.activities.some((a) => a.type === "product_published" && a.title === "Basmati Rice")).toBe(true)
  })

  it("counts a view at a Dhaka day boundary on the right side (UTC bounds)", async () => {
    // 2026-12-02T18:00:00Z is 2026-12-03 00:00 in Dhaka (first instant of the current 1-day window); one ms earlier is the day before.
    const now = new Date("2026-12-03T12:00:00.000Z")
    await recordStorefrontEvent(env.db, { sessionId: "sess_edge_in_1", visitorId: "vis_edge_in1", eventType: "product_view", source: "direct", productId: "p1", path: "/" }, new Date("2026-12-02T18:00:00.000Z"))
    await recordStorefrontEvent(env.db, { sessionId: "sess_edge_out1", visitorId: "vis_edge_out", eventType: "product_view", source: "direct", productId: "p1", path: "/" }, new Date("2026-12-02T17:59:59.999Z"))
    const overview = await readStorefrontOverview(env.db, 7, now)
    expect(overview.topProducts[0]).toMatchObject({ productId: "p1", views: 2 })
    const day = await readStorefrontOverview(env.db, 7, new Date("2026-12-03T05:00:00.000Z"))
    expect(day.engagement.productViews.total).toBe(2)
  })

  it("prunes events and sessions older than 90 days and keeps newer ones", async () => {
    const now = new Date("2026-12-03T12:00:00.000Z")
    await recordStorefrontEvent(env.db, { sessionId: "sess_old_00001", visitorId: "vis_old_0001", eventType: "page_view", source: "direct", path: "/" }, new Date("2026-08-01T10:00:00.000Z"))
    await recordStorefrontEvent(env.db, { sessionId: "sess_new_00001", visitorId: "vis_new_0001", eventType: "page_view", source: "direct", path: "/" }, new Date("2026-11-30T10:00:00.000Z"))
    await pruneStorefrontAnalytics(env.db, now.getTime())
    const count = (table: string) => (env.sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).all()[0] as { n: number }).n
    expect(count("storefront_sessions")).toBe(1)
    expect(count("storefront_events")).toBe(1)
    expect((env.sqlite.prepare("SELECT id FROM storefront_sessions").all()[0] as { id: string }).id).toBe("sess_new_00001")
  })

  it("counts begin_checkout and purchase sessions in the funnel and ignores a repeated event id", async () => {
    const now = new Date("2026-12-03T12:00:00.000Z")
    const at = new Date("2026-12-03T10:00:00.000Z")
    const base = { sessionId: "sess_funnel_aaa", visitorId: "vis_funnel_aaa" }
    expect(await recordStorefrontEvent(env.db, { ...base, eventType: "page_view" }, at)).toBe(true)
    expect(await recordStorefrontEvent(env.db, { ...base, eventType: "begin_checkout", eventId: "chk_funnel_0001" }, at)).toBe(true)
    expect(await recordStorefrontEvent(env.db, { ...base, eventType: "begin_checkout", eventId: "chk_funnel_0001" }, at)).toBe(false)
    expect(await recordStorefrontEvent(env.db, { ...base, eventType: "purchase", eventId: "BG-261203-AAAAAA" }, at)).toBe(true)
    const overview = await readStorefrontOverview(env.db, 7, now)
    expect(overview.funnel).toMatchObject({ sessions: 1, productView: 0, addToCart: 0, beginCheckout: 1, orders: 0 })
  })
})
