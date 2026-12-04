import { describe, expect, it } from "vitest"

import { freshSqlite } from "./d1"

describe("migrations applied to a fresh database", () => {
  const sqlite = freshSqlite()
  const names = (type: string) => (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = ? ORDER BY name").all(type) as { name: string }[]).map((r) => r.name)

  it("keeps the hand-written triggers that drizzle-kit does not generate", () => {
    const triggers = names("trigger")
    for (const trigger of [
      "discounts_limit_not_below_uses",
      "order_events_confirm_requires_payment",
      "order_return_items_quantity_check",
      "orders_discount_limit_insert",
      "orders_discount_limit_update",
      "product_options_in_use",
      "variant_option_values_product_option_check",
      "variants_keep_one",
      "variants_unique_combination",
    ]) {
      expect(triggers, trigger).toContain(trigger)
    }
  })

  it("keeps the products_fts search index and its sync triggers", () => {
    expect(names("table")).toContain("products_fts")
    for (const trigger of ["products_fts_category", "products_fts_delete", "products_fts_insert", "products_fts_update", "variants_fts_delete", "variants_fts_insert", "variants_fts_update"]) {
      expect(names("trigger"), trigger).toContain(trigger)
    }
  })
})
