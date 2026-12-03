import { describe, expect, it } from "vitest"

import { addToLines, parsePastedLines, readDraft, writeDraft } from "./stock-in"

const item = { variantId: "v1", name: "Rice", sku: "R-1", onHand: 4 }

describe("addToLines", () => {
  it("appends a new variant with quantity 1", () => {
    expect(addToLines([], item)).toEqual([{ ...item, quantity: 1, unitCost: null }])
  })
  it("adds to the quantity of a variant already listed", () => {
    const once = addToLines([], item)
    expect(addToLines(once, item, 3)[0]?.quantity).toBe(4)
  })
})

describe("parsePastedLines", () => {
  it("reads code and quantity separated by comma, tab or space", () => {
    expect(parsePastedLines("111, 24\n222\t6\nABC-1 5\n333")).toEqual([
      { code: "111", quantity: 24 },
      { code: "222", quantity: 6 },
      { code: "ABC-1", quantity: 5 },
      { code: "333", quantity: 1 },
    ])
  })
  it("merges repeated codes and skips blank lines", () => {
    expect(parsePastedLines("111,2\n\n111,3\n")).toEqual([{ code: "111", quantity: 5 }])
  })
  it("treats a bad quantity as 1", () => {
    expect(parsePastedLines("111, x\n222, 0")).toEqual([
      { code: "111", quantity: 1 },
      { code: "222", quantity: 1 },
    ])
  })
})

describe("draft storage", () => {
  it("round-trips and clears when empty", () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }
    writeDraft(storage, { lines: addToLines([], item), note: "n" })
    expect(readDraft(storage)?.lines[0]?.variantId).toBe("v1")
    writeDraft(storage, { lines: [], note: "" })
    expect(readDraft(storage)).toBeNull()
  })
  it("ignores garbage", () => {
    expect(readDraft({ getItem: () => "{oops" })).toBeNull()
  })
})
