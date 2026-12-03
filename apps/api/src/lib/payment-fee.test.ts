import { describe, expect, it } from "vitest"

import { basisPointsToPercent, paymentFee, percentToBasisPoints } from "./payment-fee"

describe("paymentFee", () => {
  it("is zero for none whatever the value", () => {
    expect(paymentFee(100_000, "none", 0)).toBe(0)
    expect(paymentFee(100_000, "none", 500)).toBe(0)
  })

  it("is the stored paisa for fixed", () => {
    expect(paymentFee(100_000, "fixed", 2500)).toBe(2500)
    expect(paymentFee(0, "fixed", 2500)).toBe(2500)
  })

  it("takes basis points of the base for percent", () => {
    // 1.5 percent of 1,000 taka is 15 taka
    expect(paymentFee(100_000, "percent", 150)).toBe(1500)
    expect(paymentFee(100_000, "percent", 0)).toBe(0)
    expect(paymentFee(100_000, "percent", 10_000)).toBe(100_000)
  })

  it("rounds half up to a whole paisa", () => {
    // 1.5 percent of 0.33 taka = 0.495 paisa -> 0 ; of 0.35 taka = 0.525 -> 1
    expect(paymentFee(33, "percent", 150)).toBe(0)
    expect(paymentFee(35, "percent", 150)).toBe(1)
    // exactly half: 1 percent of 50 paisa = 0.5 -> 1
    expect(paymentFee(50, "percent", 100)).toBe(1)
    expect(paymentFee(49, "percent", 100)).toBe(0)
  })

  it("converts percent and basis points", () => {
    expect(percentToBasisPoints(1.5)).toBe(150)
    expect(percentToBasisPoints(0.07)).toBe(7)
    expect(basisPointsToPercent(150)).toBe(1.5)
  })
})
