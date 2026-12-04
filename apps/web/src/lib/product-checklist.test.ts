import { describe, expect, it } from "vitest"

import { cardPreview, missingImageWarning, productChecklist } from "./product-checklist"

const variant = { price: 100, compareAtPrice: null, stockQuantity: 5, status: "active" as const, unitId: "u", unitQuantity: 1 }
const base = { name: "Rice", categoryId: "c", status: "active", variants: [variant], images: [{ id: "i" }], seoTitle: "", seoDescription: "" }
const done = (input: Parameters<typeof productChecklist>[0]) => Object.fromEntries(productChecklist(input).map((item) => [item.key, item.done]))

describe("productChecklist", () => {
  it("is complete when every part is filled, SEO being only a suggestion", () => {
    expect(done(base)).toEqual({ name: true, price: true, image: true, category: true, stock: true, seo: false })
    expect(productChecklist(base).find((item) => item.key === "seo")?.soft).toBe(true)
  })
  it("flags what is missing", () => {
    const empty = { ...base, name: " ", categoryId: null, images: [], variants: [{ ...variant, price: null, stockQuantity: 0 }] }
    expect(done(empty)).toEqual({ name: false, price: false, image: false, category: false, stock: false, seo: false })
  })
  it("ignores archived variants and needs every live one priced", () => {
    expect(done({ ...base, variants: [variant, { ...variant, price: null }] }).price).toBe(false)
    expect(done({ ...base, variants: [variant, { ...variant, price: null, status: "archived" }] }).price).toBe(true)
  })
  it("counts SEO once a title or description is given", () => {
    expect(done({ ...base, seoDescription: "x" }).seo).toBe(true)
  })
})

describe("missingImageWarning", () => {
  it("warns only for an active product without images", () => {
    expect(missingImageWarning({ status: "active", images: [] })).toBe(true)
    expect(missingImageWarning({ status: "draft", images: [] })).toBe(false)
    expect(missingImageWarning({ status: "active", images: [{ id: "i" }] })).toBe(false)
  })
})

describe("cardPreview", () => {
  it("shows the lowest live price with its discount", () => {
    const preview = cardPreview([{ ...variant, price: 80, compareAtPrice: 100 }, { ...variant, price: 200 }])
    expect(preview).toMatchObject({ price: 80, compareAt: 100, discountPercent: 20, hasVariants: true })
  })
  it("ignores a compare price that is not higher", () => {
    expect(cardPreview([{ ...variant, compareAtPrice: 100 }])).toMatchObject({ compareAt: null, discountPercent: null, hasVariants: false })
  })
  it("has no price yet for an empty form", () => {
    expect(cardPreview([{ ...variant, price: null }]).price).toBeNull()
  })
})
