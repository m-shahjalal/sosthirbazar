import { describe, expect, it } from "vitest"

import { spellings } from "./list"

describe("spellings", () => {
  it("returns a plain word once", () => {
    expect(spellings("ghee")).toEqual(["ghee"])
  })

  it("adds the precomposed form of a decomposed nukta letter", () => {
    expect(spellings("গাওয়া")).toEqual(["গাওয়া", "গাওয়া"])
  })

  it("adds the decomposed form of a precomposed nukta letter", () => {
    expect(spellings("গাওয়া")).toEqual(["গাওয়া", "গাওয়া"])
  })

  it("handles ড় and ঢ়", () => {
    expect(spellings("ড়ঢ়")).toContain("ড়ঢ়")
  })
})
