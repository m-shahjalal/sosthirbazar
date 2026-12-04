import { describe, expect, it } from "vitest"

import { activeFilters, listingHref, pageRedirect, pageWindow, parseListing } from "./listing"

describe("parseListing", () => {
  it("defaults", () => {
    expect(parseListing({})).toEqual({ q: "", category: "", collection: "", sort: "featured", deals: false, priceMin: null, priceMax: null, inStock: false, page: 1 })
  })
  it("reads values and ignores junk", () => {
    expect(parseListing({ q: "  rice   oil ", sort: "price_desc", deals: "true", page: "3" })).toEqual({ q: "rice oil", category: "", collection: "", sort: "price_desc", deals: true, priceMin: null, priceMax: null, inStock: false, page: 3 })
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

describe("price and stock", () => {
  it("parses Bangla digits and swaps a reversed range", () => {
    expect(parseListing({ price_min: "৫০০", price_max: "১০০", in_stock: "1" })).toMatchObject({ priceMin: 100, priceMax: 500, inStock: true })
    expect(parseListing({ price_min: "abc", price_max: "-4" })).toMatchObject({ priceMin: null, priceMax: null })
  })
  it("writes them and counts one price filter", () => {
    const state = parseListing({ price_min: "10", price_max: "20", in_stock: "true" })
    expect(listingHref(state)).toBe("/products?price_min=10&price_max=20&in_stock=1")
    expect(activeFilters(state)).toBe(2)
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

describe("pageRedirect", () => {
  it("leaves absent and valid pages alone", () => {
    expect(pageRedirect(undefined, 3)).toBeNull();
    expect(pageRedirect("1", 3)).toBeNull();
    expect(pageRedirect("3", 3)).toBeNull();
  });
  it("sends a page past the end to the last page", () => {
    expect(pageRedirect("99", 3)).toBe(3);
    expect(pageRedirect("20000", 3)).toBe(3);
    expect(pageRedirect("2", 0)).toBe(1);
  });
  it("sends a page below 1 or not a whole number to page 1", () => {
    expect(pageRedirect("0", 3)).toBe(1);
    expect(pageRedirect("-4", 3)).toBe(1);
    expect(pageRedirect("abc", 3)).toBe(1);
    expect(pageRedirect("1.5", 3)).toBe(1);
    expect(pageRedirect(["9", "1"], 3)).toBe(3);
  });
});
