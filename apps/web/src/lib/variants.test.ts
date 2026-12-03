import { describe, expect, it } from "vitest"

import { combinationCount, combinations, emptyRow, type OptionSelection, rowTitle, syncRows, validateRows, type VariantRow } from "./variants"

const weight: OptionSelection = { optionId: "w", valueIds: ["g900", "kg12"] }
const pack: OptionSelection = { optionId: "p", valueIds: ["one", "two"] }
const library = [
  { id: "w", nameBn: "ওজন", nameEn: "Weight", sortOrder: 0, usedBy: 0, values: [{ id: "g900", labelBn: "৯০০ গ্রাম", labelEn: "900 g", sortOrder: 0, usedBy: 0 }, { id: "kg12", labelBn: "১.২ কেজি", labelEn: "1.2 kg", sortOrder: 1, usedBy: 0 }] },
  { id: "p", nameBn: "প্যাক", nameEn: "Pack", sortOrder: 1, usedBy: 0, values: [{ id: "one", labelBn: "১টি", labelEn: "1 pc", sortOrder: 0, usedBy: 0 }, { id: "two", labelBn: "২টি", labelEn: "2 pc", sortOrder: 1, usedBy: 0 }] },
]

const saved = (overrides: Partial<VariantRow> = {}): VariantRow => ({ ...emptyRow("unit-kg"), id: "v1", sku: "A-1", price: 100, stockQuantity: 7, ...overrides })

describe("combinations", () => {
  it("builds one row per combination, first option slowest", () => {
    expect(combinations([weight, pack]).map((c) => c.map((v) => v.valueId).join("+"))).toEqual(["g900+one", "g900+two", "kg12+one", "kg12+two"])
    expect(combinationCount([weight, pack])).toBe(4)
    expect(combinationCount([])).toBe(1)
  })
})

describe("syncRows", () => {
  it("moves the default variant of a product without options to the first combination", () => {
    const rows = syncRows([saved()], [weight])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ id: "v1", sku: "A-1", price: 100, stockQuantity: 7 })
    expect(rows[0]?.optionValues).toEqual([{ optionId: "w", valueId: "g900" }])
    expect(rows[1]).toMatchObject({ id: null, price: 100, unitId: "unit-kg", sku: "" })
  })
  it("keeps rows whose combination survives and drops the rest", () => {
    const first = syncRows([saved()], [weight, pack])
    expect(first).toHaveLength(4)
    const second = syncRows(first.map((row, i) => ({ ...row, id: `v${i}`, sku: `S${i}` })), [{ optionId: "w", valueIds: ["g900"] }, pack])
    expect(second.map((row) => row.sku)).toEqual(["S0", "S1"])
  })
  it("turns the first row into the default variant when the options go away", () => {
    const rows = syncRows(syncRows([saved()], [weight]), [])
    expect(rows).toHaveLength(1)
    expect(rows[0]?.optionValues).toEqual([])
  })
})

describe("validateRows", () => {
  it("requires a price and a unit", () => {
    const errors = validateRows([{ ...emptyRow(null), key: "a" }])
    expect(errors.a).toMatchObject({ price: "required", unitId: "required" })
  })
  it("rejects a compare-at price below the price", () => {
    expect(validateRows([{ ...saved(), key: "a", compareAtPrice: 50 }]).a).toMatchObject({ compareAtPrice: "compareAt" })
    expect(validateRows([{ ...saved(), key: "a", compareAtPrice: 100 }]).a).toBeUndefined()
  })
  it("flags both rows of a repeated SKU or barcode, ignoring case", () => {
    const errors = validateRows([{ ...saved(), key: "a", sku: "x" }, { ...saved({ id: "v2" }), key: "b", sku: "X", barcode: "9", price: 5 }, { ...saved({ id: "v3" }), key: "c", sku: "y", barcode: "9" }])
    expect(errors.a?.sku).toBe("duplicate")
    expect(errors.b?.sku).toBe("duplicate")
    expect(errors.b?.barcode).toBe("duplicate")
    expect(errors.c?.barcode).toBe("duplicate")
  })
  it("wants a whole opening stock only for new rows", () => {
    expect(validateRows([{ ...saved(), id: null, key: "a", stockQuantity: 1.5 }]).a?.stockQuantity).toBe("wholeNumber")
    expect(validateRows([{ ...saved(), key: "a", stockQuantity: 1.5 }]).a).toBeUndefined()
  })
})

describe("rowTitle", () => {
  it("joins the labels in option order per language", () => {
    const row = { optionValues: [{ optionId: "p", valueId: "two" }, { optionId: "w", valueId: "kg12" }] }
    expect(rowTitle(row, [weight, pack], library, "en")).toBe("1.2 kg / 2 pc")
    expect(rowTitle(row, [weight, pack], library, "bn")).toBe("১.২ কেজি / ২টি")
    expect(rowTitle({ optionValues: [] }, [], library, "en")).toBe("")
  })
})
