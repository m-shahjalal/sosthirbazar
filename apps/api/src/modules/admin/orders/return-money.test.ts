import { describe, expect, it } from "vitest"

import { computeProfit, type ProfitLine } from "../reports/profit"
import { checkReturn, discountShares, suggestRefund } from "./return-money"

const lines = [
  { id: "a", quantity: 3, unitPrice: 10_000 }, // 300.00
  { id: "b", quantity: 1, unitPrice: 20_000 }, // 200.00
]

describe("discountShares", () => {
  it("splits in proportion and adds up exactly", () => {
    const shares = discountShares(lines, 5_000)
    expect(shares.get("a")).toBe(3_000)
    expect(shares.get("b")).toBe(2_000)
  })
  it("gives the remainder to the last line", () => {
    const odd = discountShares([{ id: "a", quantity: 1, unitPrice: 1_000 }, { id: "b", quantity: 1, unitPrice: 1_000 }, { id: "c", quantity: 1, unitPrice: 1_000 }], 100)
    expect([...odd.values()].reduce((a, b) => a + b, 0)).toBe(100)
  })
})

describe("suggestRefund", () => {
  const base = { lines, discountAmount: 5_000, deliveryFee: 6_000, paymentFee: 1_000, returnedBefore: new Map<string, number>() }
  it("refunds price less the proportional discount, without fees on a partial return", () => {
    const r = suggestRefund({ ...base, returning: [{ id: "a", quantity: 1 }] })
    expect(r.wholeOrder).toBe(false)
    expect(r.suggested).toBe(10_000 - 1_000) // line a share 3000 over 3 units
  })
  it("refunds the fees only when everything is returned", () => {
    const r = suggestRefund({ ...base, returning: [{ id: "a", quantity: 3 }, { id: "b", quantity: 1 }] })
    expect(r.wholeOrder).toBe(true)
    expect(r.linesAmount).toBe(50_000 - 5_000)
    expect(r.suggested).toBe(45_000 + 6_000 + 1_000)
  })
  it("adds the fees to the return that completes the order, once", () => {
    const first = suggestRefund({ ...base, returning: [{ id: "a", quantity: 3 }] })
    const last = suggestRefund({ ...base, returnedBefore: new Map([["a", 3]]), returning: [{ id: "b", quantity: 1 }] })
    expect(first.suggested + last.suggested).toBe(45_000 + 7_000)
  })
})

describe("checkReturn", () => {
  it("enforces what is left", () => {
    expect(checkReturn(lines, new Map([["a", 2]]), [{ id: "a", quantity: 2 }])).toEqual({ error: "too_many", id: "a" })
    expect(checkReturn(lines, new Map(), [{ id: "a", quantity: 3 }])).toBeNull()
    expect(checkReturn(lines, new Map(), [])).toEqual({ error: "empty" })
    expect(checkReturn(lines, new Map(), [{ id: "z", quantity: 1 }])).toEqual({ error: "unknown_line", id: "z" })
  })
})

describe("computeProfit", () => {
  const line = (over: Partial<ProfitLine>): ProfitLine => ({
    id: "a", orderId: "o1", quantity: 2, unitPrice: 10_000, unitCost: 6_000, productId: "p", productName: "P", categoryId: "c", categoryName: "C", restocked: 0, damaged: 0, day: "2026-12-03", ...over,
  })
  it("is revenue less cost, net of the discount", () => {
    const r = computeProfit([line({})], new Map([["o1", 1_000]]), "day")
    expect(r.totals).toMatchObject({ revenue: 19_000, cost: 12_000, profit: 7_000, orders: 1, unknownCostOrders: 0 })
  })
  it("a restocked return removes revenue and cost, a damaged one keeps the cost", () => {
    const restocked = computeProfit([line({ restocked: 1 })], new Map(), "day")
    expect(restocked.totals).toMatchObject({ revenue: 10_000, cost: 6_000, profit: 4_000 })
    const damaged = computeProfit([line({ damaged: 1 })], new Map(), "day")
    expect(damaged.totals).toMatchObject({ revenue: 10_000, cost: 12_000, profit: -2_000 })
  })
  it("leaves orders without a cost snapshot out and counts them", () => {
    const r = computeProfit([line({}), line({ id: "b", orderId: "o2", unitCost: null })], new Map(), "product")
    expect(r.totals.unknownCostOrders).toBe(1)
    expect(r.totals.revenue).toBe(20_000)
  })
})
