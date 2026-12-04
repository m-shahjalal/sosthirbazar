import { describe, expect, it } from "vitest"

import { baseQuantity, formatUnitLabel } from "./units"

const kg = { symbolBn: "কেজি", symbolEn: "kg" }

describe("units", () => {
  it("formats the pack content with the unit symbol per locale", () => {
    expect(formatUnitLabel(5, kg, "en")).toBe("5 kg")
    expect(formatUnitLabel(1.5, kg, "en")).toBe("1.5 kg")
    expect(formatUnitLabel(500, { symbolBn: "গ্রাম", symbolEn: "g" }, "bn")).toBe("৫০০ গ্রাম")
    expect(formatUnitLabel(1.25, kg, "bn")).toBe("১.২৫ কেজি")
  })

  it("converts to the base unit without float noise", () => {
    expect(baseQuantity(1.5, 1000)).toBe(1500)
    expect(baseQuantity(0.1, 3)).toBe(0.3)
    expect(baseQuantity(2, 12)).toBe(24)
  })
})
