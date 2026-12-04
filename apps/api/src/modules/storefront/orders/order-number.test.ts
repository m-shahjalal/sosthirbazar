import { describe, expect, it } from "vitest"

import { generateOrderNumber, normalizeOrderNumber } from "./order-number"

describe("normalizeOrderNumber", () => {
  it("upper cases, drops spaces and turns Bangla digits and unicode dashes into ASCII", () => {
    expect(normalizeOrderNumber(" bg-261203-rk9h8g ")).toBe("BG-261203-RK9H8G")
    expect(normalizeOrderNumber("BG–৩৩৯৭১০")).toBe("BG-339710")
    expect(normalizeOrderNumber("bg 339710")).toBe("BG339710")
    expect(normalizeOrderNumber("")).toBe("")
  })
})

describe("generateOrderNumber", () => {
  it("uses the SB- prefix and the Dhaka date", () => {
    expect(generateOrderNumber(new Date("2026-12-03T10:00:00Z"))).toMatch(/^SB-261203-[0-9A-HJKMNP-TV-Z]{6}$/)
  })
})
