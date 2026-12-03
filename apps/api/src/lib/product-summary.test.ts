import { describe, expect, it } from "vitest"

import { categoryTrail, fillDays, marginPercent, windowStartIso } from "./product-summary"

const now = new Date("2026-12-04T10:00:00.000Z")

describe("fillDays", () => {
  it("returns one entry per day, oldest first, zero filled", () => {
    const days = fillDays([{ date: "2026-12-03", units: 4, revenue: 20_000 }], now, 5)
    expect(days.map((day) => day.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"])
    expect(days[3]).toEqual({ date: "2026-12-03", units: 4, revenue: 20_000 })
    expect(days[0]).toEqual({ date: "2026-11-30", units: 0, revenue: 0 })
  })
  it("uses the Dhaka date, which is already tomorrow late in the UTC evening", () => {
    const late = new Date("2026-12-04T19:00:00.000Z")
    expect(fillDays([], late, 2).map((day) => day.date)).toEqual(["2026-12-04", "2026-12-05"])
  })
})

describe("windowStartIso", () => {
  it("is the Dhaka midnight of the first day", () => {
    expect(windowStartIso(now, 5)).toBe("2026-11-29T18:00:00.000Z")
  })
})

describe("marginPercent", () => {
  it("is a percent of revenue", () => {
    expect(marginPercent(10_000, 7_500)).toBe(25)
    expect(marginPercent(30_000, 20_000)).toBe(33.3)
  })
  it("is null without revenue", () => {
    expect(marginPercent(0, 0)).toBeNull()
  })
})

describe("categoryTrail", () => {
  const all = [
    { id: "a", parentId: null, name: "Grocery" },
    { id: "b", parentId: "a", name: "Vegetables" },
    { id: "c", parentId: "b", name: "Roots" },
  ]
  it("walks to the root", () => {
    expect(categoryTrail(all, "c").map((step) => step.name)).toEqual(["Grocery", "Vegetables", "Roots"])
  })
  it("survives a cycle and an unknown id", () => {
    expect(categoryTrail([{ id: "x", parentId: "y", name: "X" }, { id: "y", parentId: "x", name: "Y" }], "x")).toHaveLength(2)
    expect(categoryTrail(all, "zzz")).toEqual([])
  })
})
