import { describe, expect, it } from "vitest"

import {
  backorderCount,
  checkVariantSet,
  combinationCount,
  combinationKey,
  combinations,
  isSellable,
  stockLevelOf,
} from "./variants"

const weight = { optionId: "weight", valueIds: ["g900", "kg12"] }
const pack = { optionId: "pack", valueIds: ["one", "two"] }
const row = (...values: [string, string][]) => ({ optionValues: values.map(([optionId, valueId]) => ({ optionId, valueId })) })

describe("combinations", () => {
  it("builds the cartesian product, first option slowest", () => {
    expect(combinations([["a", "b"], ["x", "y"]])).toEqual([["a", "x"], ["a", "y"], ["b", "x"], ["b", "y"]])
  })
  it("gives one empty combination without options", () => {
    expect(combinations([])).toEqual([[]])
    expect(combinationCount([])).toBe(1)
  })
  it("counts without building", () => {
    expect(combinationCount([["a", "b"], ["x", "y", "z"]])).toBe(6)
  })
  it("keys a combination independent of order", () => {
    expect(combinationKey([{ optionId: "a", valueId: "1" }, { optionId: "b", valueId: "2" }])).toBe(
      combinationKey([{ optionId: "b", valueId: "2" }, { optionId: "a", valueId: "1" }]),
    )
  })
})

describe("checkVariantSet", () => {
  it("accepts one default variant without options", () => {
    expect(checkVariantSet({ options: [], variants: [{ sku: "A", optionValues: [] }] })).toBeNull()
  })
  it("refuses a second variant without options", () => {
    expect(checkVariantSet({ options: [], variants: [{ optionValues: [] }, { optionValues: [] }] })).toEqual({ error: "default_variant_only" })
  })
  it("accepts all generated rows", () => {
    const rows = combinations([weight.valueIds, pack.valueIds]).map(([w, p]) => row(["weight", w!], ["pack", p!]))
    expect(checkVariantSet({ options: [weight, pack], variants: rows })).toBeNull()
  })
  it("limits options to 3", () => {
    const options = ["a", "b", "c", "d"].map((optionId) => ({ optionId, valueIds: ["1"] }))
    expect(checkVariantSet({ options, variants: [row()] })).toEqual({ error: "too_many_options" })
  })
  it("limits variants to 100", () => {
    const many = Array.from({ length: 101 }, (_, i) => row(["weight", `v${i}`]))
    const valueIds = many.map((_, i) => `v${i}`)
    expect(checkVariantSet({ options: [{ optionId: "weight", valueIds }], variants: many })).toEqual({ error: "too_many_variants" })
    expect(checkVariantSet({ options: [{ optionId: "weight", valueIds: valueIds.slice(0, 100) }], variants: many.slice(0, 100) })).toBeNull()
  })
  it("flags a repeated combination with its index", () => {
    expect(checkVariantSet({ options: [weight], variants: [row(["weight", "g900"]), row(["weight", "g900"])] })).toEqual({
      error: "duplicate_combination",
      index: 1,
    })
  })
  it("flags a missing or unselected value", () => {
    expect(checkVariantSet({ options: [weight, pack], variants: [row(["weight", "g900"])] })).toEqual({ error: "missing_option_value", index: 0 })
    expect(checkVariantSet({ options: [weight], variants: [row(["weight", "other"])] })).toEqual({ error: "value_not_selected", index: 0 })
  })
  it("flags a repeated SKU (case-insensitive) or barcode", () => {
    const base = { options: [weight] }
    expect(checkVariantSet({ ...base, variants: [{ sku: "ab", ...row(["weight", "g900"]) }, { sku: "AB", ...row(["weight", "kg12"]) }] })).toEqual({
      error: "duplicate_sku",
      index: 1,
    })
    expect(
      checkVariantSet({ ...base, variants: [{ barcode: "1", ...row(["weight", "g900"]) }, { barcode: "1", ...row(["weight", "kg12"]) }] }),
    ).toEqual({ error: "duplicate_barcode", index: 1 })
  })
})

describe("stock", () => {
  it("is sellable with stock or with continue selling", () => {
    expect(isSellable({ stockQuantity: 0, continueSelling: false })).toBe(false)
    expect(isSellable({ stockQuantity: 0, continueSelling: true })).toBe(true)
    expect(isSellable({ stockQuantity: 3, continueSelling: false })).toBe(true)
  })
  it("counts backorders only with continue selling", () => {
    expect(backorderCount({ stockQuantity: -4, continueSelling: true })).toBe(4)
    expect(backorderCount({ stockQuantity: 4, continueSelling: true })).toBe(0)
  })
  it("grades the level", () => {
    expect([stockLevelOf(0), stockLevelOf(-2), stockLevelOf(10), stockLevelOf(11)]).toEqual(["out", "out", "low", "in"])
    expect([stockLevelOf(5, 3), stockLevelOf(3, 3), stockLevelOf(1, 0), stockLevelOf(0, 0)]).toEqual(["in", "low", "in", "out"])
  })
})
