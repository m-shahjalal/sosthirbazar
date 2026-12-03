import { describe, expect, it } from "vitest"

import { checkAdjustment, deltaOf, stockLevelOf } from "./stock"

const base = { onHand: 5, continueSelling: false }

describe("checkAdjustment", () => {
  it("needs a reason", () => {
    expect(checkAdjustment({ ...base, reason: "", value: 3 })).toBe("reason")
  })

  it("applies the sign rule of each reason", () => {
    expect(checkAdjustment({ ...base, reason: "received", value: 4 })).toBeNull()
    expect(checkAdjustment({ ...base, reason: "received", value: -4 })).toBe("sign")
    expect(checkAdjustment({ ...base, reason: "damaged", value: -2 })).toBeNull()
    expect(checkAdjustment({ ...base, reason: "damaged", value: 2 })).toBe("sign")
    expect(checkAdjustment({ ...base, reason: "expired", value: 2 })).toBe("sign")
    expect(checkAdjustment({ ...base, reason: "correction", value: 2 })).toBeNull()
    expect(checkAdjustment({ ...base, reason: "correction", value: -2 })).toBeNull()
  })

  it("rejects empty, zero and fractional changes", () => {
    expect(checkAdjustment({ ...base, reason: "correction", value: null })).toBe("number")
    expect(checkAdjustment({ ...base, reason: "correction", value: 0 })).toBe("number")
    expect(checkAdjustment({ ...base, reason: "received", value: 1.5 })).toBe("number")
  })

  it("refuses a result below zero unless the variant continues selling", () => {
    expect(checkAdjustment({ ...base, reason: "damaged", value: -6 })).toBe("below_zero")
    expect(checkAdjustment({ ...base, reason: "damaged", value: -5 })).toBeNull()
    expect(checkAdjustment({ ...base, reason: "correction", value: -9, continueSelling: true, onHand: 5 })).toBeNull()
  })

  it("treats the value of a count as the counted quantity", () => {
    expect(checkAdjustment({ ...base, reason: "count", value: 0 })).toBeNull()
    expect(checkAdjustment({ ...base, reason: "count", value: 12 })).toBeNull()
    expect(checkAdjustment({ ...base, reason: "count", value: 5 })).toBe("unchanged")
    expect(checkAdjustment({ ...base, reason: "count", value: -1 })).toBe("below_zero")
  })
})

describe("deltaOf", () => {
  it("is counted minus on hand for a count, else the value", () => {
    expect(deltaOf("count", 12, 9)).toBe(3)
    expect(deltaOf("count", 4, 9)).toBe(-5)
    expect(deltaOf("received", 7, 9)).toBe(7)
  })
})

describe("stockLevelOf", () => {
  it("uses the threshold of the variant", () => {
    expect([stockLevelOf(0, 3), stockLevelOf(-2, 3), stockLevelOf(3, 3), stockLevelOf(4, 3), stockLevelOf(1, 0)]).toEqual(["out", "out", "low", "in", "in"])
  })
})
