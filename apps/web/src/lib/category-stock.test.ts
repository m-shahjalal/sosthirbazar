import { describe, expect, it } from "vitest"

import { topCategories } from "./category-stock"

describe("topCategories", () => {
  it("sorts descending and keeps everything when within the limit", () => {
    const rows = [{ name: "a", stockValue: 1 }, { name: "b", stockValue: 5 }]
    expect(topCategories(rows, "Others").map((r) => r.name)).toEqual(["b", "a"])
  })
  it("folds the tail into an others row", () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ name: `c${i}`, stockValue: i + 1 }))
    const result = topCategories(rows, "Others")
    expect(result).toHaveLength(11)
    expect(result[0]?.name).toBe("c13")
    expect(result[10]).toEqual({ name: "Others", stockValue: 1 + 2 + 3 + 4 })
  })
})
