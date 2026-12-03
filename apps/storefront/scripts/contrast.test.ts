import { describe, expect, it } from "vitest"

import { contrast, pairs, readColorTokens, resolve } from "./contrast"
import { findViolations } from "./focus-guard"

describe("colour tokens", () => {
  const tokens = readColorTokens()

  it("declares the semantic tokens", () => {
    for (const name of ["brand", "brand-strong", "brand-stronger", "accent", "accent-fill", "surface", "surface-card", "emerald-500", "emerald-600", "emerald-700"]) {
      expect(tokens[name], name).toBeTruthy()
    }
    expect(tokens.brand).toBe("#228b3e")
    expect(tokens["brand-strong"]).toBe("#116a28")
  })

  it("matches the contrast helper to known values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1)
    expect(contrast("#228b3e", "#ffffff")).toBeCloseTo(4.35, 1)
  })

  it.each(pairs)("$fg on $bg ($use) reaches $min", ({ fg, bg, min }) => {
    expect(contrast(resolve(fg, tokens), resolve(bg, tokens))).toBeGreaterThanOrEqual(min)
  })

  it("keeps the logo green out of small text: it fails 4.5 on white", () => {
    expect(contrast(resolve("brand", tokens), "#ffffff")).toBeLessThan(4.5)
  })
})

describe("focus guard", () => {
  it("finds no outline-none without a focus-visible replacement in the storefront", () => {
    expect(findViolations()).toEqual([])
  })

  it("flags the bad patterns", () => {
    expect(findViolations({ "a.tsx": '<a className="focus:outline-none">' })).toHaveLength(1)
    expect(findViolations({ "a.tsx": '<a className="outline-none">' })).toHaveLength(1)
    expect(findViolations({ "a.tsx": '<a className="focus-visible:outline-none focus-visible:ring-2">' })).toEqual([])
    expect(findViolations({ "a.tsx": '<input className="focus-visible:outline-none focus-visible:border-emerald-600">' })).toEqual([])
    expect(findViolations({ "a.css": "a:focus { outline: none; }" })).toHaveLength(1)
    expect(findViolations({ "a.css": "a:focus:not(:focus-visible) { outline: none; }" })).toEqual([])
  })
})
