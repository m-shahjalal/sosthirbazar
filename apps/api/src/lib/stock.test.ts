import { describe, expect, it } from "vitest"

import { checkAdjustment, deltaForCount, findShortages } from "./stock"

describe("checkAdjustment", () => {
  it("accepts the sign that fits each reason", () => {
    expect(checkAdjustment("received", [{ variantId: "a", delta: 5 }])).toBeNull()
    expect(checkAdjustment("damaged", [{ variantId: "a", delta: -1 }])).toBeNull()
    expect(checkAdjustment("expired", [{ variantId: "a", delta: -1 }])).toBeNull()
    expect(checkAdjustment("correction", [{ variantId: "a", delta: -1 }, { variantId: "b", delta: 2 }])).toBeNull()
    expect(checkAdjustment("count", [{ variantId: "a", counted: 0 }])).toBeNull()
  })

  it("rejects the wrong sign", () => {
    expect(checkAdjustment("received", [{ variantId: "a", delta: -5 }])).toEqual({ error: "reason_sign", index: 0 })
    expect(checkAdjustment("damaged", [{ variantId: "a", delta: -1 }, { variantId: "b", delta: 1 }])).toEqual({ error: "reason_sign", index: 1 })
    expect(checkAdjustment("expired", [{ variantId: "a", delta: 3 }])).toEqual({ error: "reason_sign", index: 0 })
  })

  it("rejects bad shapes", () => {
    expect(checkAdjustment("received", [])).toEqual({ error: "empty" })
    expect(checkAdjustment("received", Array.from({ length: 201 }, (_, i) => ({ variantId: `v${i}`, delta: 1 })))).toEqual({ error: "too_many" })
    expect(checkAdjustment("received", [{ variantId: "a", delta: 1 }, { variantId: "a", delta: 2 }])).toEqual({ error: "duplicate_variant", index: 1 })
    expect(checkAdjustment("received", [{ variantId: "a" }])).toEqual({ error: "item_shape", index: 0 })
    expect(checkAdjustment("count", [{ variantId: "a", delta: 1, counted: 1 }])).toEqual({ error: "item_shape", index: 0 })
    expect(checkAdjustment("correction", [{ variantId: "a", delta: 0 }])).toEqual({ error: "zero_delta", index: 0 })
    expect(checkAdjustment("received", [{ variantId: "a", counted: 3 }])).toEqual({ error: "counted_needs_count", index: 0 })
    expect(checkAdjustment("count", [{ variantId: "a", delta: 3 }])).toEqual({ error: "item_shape", index: 0 })
  })

  it("allows exactly 200 items", () => {
    expect(checkAdjustment("received", Array.from({ length: 200 }, (_, i) => ({ variantId: `v${i}`, delta: 1 })))).toBeNull()
  })
})

describe("deltaForCount", () => {
  it("is counted minus on hand", () => {
    expect(deltaForCount(9, 12)).toBe(3)
    expect(deltaForCount(9, 4)).toBe(-5)
    expect(deltaForCount(9, 9)).toBe(0)
  })
})

describe("findShortages", () => {
  const stock = new Map([
    ["a", { onHand: 5, continueSelling: false }],
    ["b", { onHand: 1, continueSelling: true }],
  ])
  it("lists variants that would go negative and cannot be backordered", () => {
    expect(findShortages([{ variantId: "a", delta: -6 }, { variantId: "b", delta: -4 }], stock)).toEqual([{ variantId: "a", onHand: 5 }])
  })
  it("allows reaching exactly zero and any count of zero or more", () => {
    expect(findShortages([{ variantId: "a", delta: -5 }], stock)).toEqual([])
    expect(findShortages([{ variantId: "a", counted: 0 }], stock)).toEqual([])
  })
})
