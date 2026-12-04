import { describe, expect, it } from "vitest"

import { categoryTree, moveWithinSiblings } from "./category-tree"

const c = (id: string, parentId: string | null, sortOrder: number, name = id) => ({ id, name, parentId, sortOrder })

describe("categoryTree", () => {
  it("nests children under their parent with a stable order", () => {
    const rows = categoryTree([c("b-child", "b", 0), c("b", null, 1), c("a", null, 0), c("a2", "a", 1), c("a1", "a", 0)])
    expect(rows.map((row) => [row.id, row.depth])).toEqual([["a", 0], ["a1", 1], ["a2", 1], ["b", 0], ["b-child", 1]])
  })
  it("breaks ties by name and keeps orphans visible", () => {
    const rows = categoryTree([c("x", null, 0, "Zeta"), c("y", null, 0, "Alpha"), c("o", "gone", 5)])
    expect(rows.map((row) => row.id)).toEqual(["y", "x", "o"])
  })
})

describe("moveWithinSiblings", () => {
  it("only renumbers siblings of the same parent", () => {
    const all = [c("a", null, 0), c("a1", "a", 0), c("a2", "a", 1), c("b", null, 1)]
    expect(moveWithinSiblings(all, "a2", -1)).toEqual([{ id: "a2", sortOrder: 0 }, { id: "a1", sortOrder: 1 }])
    expect(moveWithinSiblings(all, "a1", -1)).toEqual([])
    expect(moveWithinSiblings(all, "a", 1)).toEqual([{ id: "b", sortOrder: 0 }, { id: "a", sortOrder: 1 }])
  })
})
