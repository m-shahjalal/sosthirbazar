import { describe, expect, it } from "vitest"

import { listingHref, pageWindow, parseListing } from "./listing"

describe("parseListing", () => {
  it("defaults", () => {
    expect(parseListing({})).toEqual({ q: "", category: "", collection: "", sort: "featured", deals: false, page: 1 })
  })
  it("reads values and ignores junk", () => {
    expect(parseListing({ q: "  rice   oil ", sort: "price_desc", deals: "true", page: "3" })).toEqual({ q: "rice oil", category: "", collection: "", sort: "price_desc", deals: true, page: 3 })
    expect(parseListing({ sort: "hack", page: "-2", deals: "1" })).toMatchObject({ sort: "featured", page: 1, deals: false })
    expect(parseListing({ page: ["4", "5"] }).page).toBe(4)
  })
})

describe("listingHref", () => {
  it("omits defaults", () => {
    expect(listingHref({})).toBe("/products")
    expect(listingHref({ sort: "featured", page: 1 })).toBe("/products")
  })
  it("writes a canonical query", () => {
    expect(listingHref({ q: "rice", category: "oil", sort: "discount", deals: true, page: 2 })).toBe("/products?q=rice&category=oil&sort=discount&deals=true&page=2")
  })
})

describe("pageWindow", () => {
  it("shows all of a short list", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3])
  })
  it("adds gaps", () => {
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10])
    expect(pageWindow(1, 10)).toEqual([1, 2, null, 10])
  })
})
