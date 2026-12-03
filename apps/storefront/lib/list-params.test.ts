import { describe, expect, it } from "vitest"

import { activeFilterCount, emptyListParams, normalizeDigits, parseListParams, serializeListParams, toApiQuery } from "./list-params"

const parse = (query: string) => parseListParams(new URLSearchParams(query))

describe("normalizeDigits", () => {
  it("turns Bangla digits into ASCII and drops thousands marks", () => {
    expect(normalizeDigits("১২৩")).toBe("123")
    expect(normalizeDigits("১,২৩৪")).toBe("1234")
    expect(normalizeDigits("12৩")).toBe("123")
    expect(normalizeDigits("abc")).toBe("abc")
  })
})

describe("parseListParams", () => {
  it("returns the defaults for an empty query", () => {
    expect(parse("")).toEqual(emptyListParams)
  })

  it("reads every parameter, with Bangla digits", () => {
    const params = parse("q=%20%20rice%20%20flour&sort=price_asc&price_min=%E0%A7%A7%E0%A7%A6%E0%A7%A6&price_max=500&in_stock=true&organic=1&deals=true&brand=b2,b1,b2&attr=a1:v1,a2:v2&page=%E0%A7%A9&pageSize=48")
    expect(params).toEqual({
      q: "rice flour",
      sort: "price_asc",
      page: 3,
      pageSize: 48,
      priceMin: 100,
      priceMax: 500,
      inStock: true,
      organic: true,
      deals: true,
      brand: ["b1", "b2"],
      attr: ["a1:v1", "a2:v2"],
    })
  })

  it("ignores values that are out of range or malformed", () => {
    const params = parse("sort=nonsense&page=0&price_min=-5&price_max=abc&brand=ok,bad%20id,%3Cscript%3E&attr=nocolon,a:b:c&in_stock=maybe&pageSize=7")
    expect(params.sort).toBeNull()
    expect(params.page).toBe(1)
    expect(params.priceMin).toBeNull()
    expect(params.priceMax).toBeNull()
    expect(params.brand).toEqual(["ok"])
    expect(params.attr).toEqual([])
    expect(params.inStock).toBe(false)
    expect(params.pageSize).toBe(24)
    expect(parse("page=201").page).toBe(1)
    expect(parse("page=200").page).toBe(200)
  })

  it("swaps a reversed price range and caps the query at 100 characters", () => {
    expect(parse("price_min=900&price_max=100")).toMatchObject({ priceMin: 100, priceMax: 900 })
    expect(parse(`q=${"a".repeat(150)}`).q).toHaveLength(100)
  })

  it("accepts a plain object, as the page's searchParams are", () => {
    expect(parseListParams({ q: "milk", page: ["2", "3"], sort: undefined })).toMatchObject({ q: "milk", page: 2 })
  })

  it("caps the brand list at 20", () => {
    const many = Array.from({ length: 30 }, (_, i) => `b${i}`).join(",")
    expect(parse(`brand=${many}`).brand).toHaveLength(20)
  })
})

describe("serializeListParams", () => {
  it("is empty for the defaults", () => {
    expect(serializeListParams({})).toBe("")
    expect(serializeListParams({ page: 1, pageSize: 24, sort: "newest" })).toBe("")
    expect(serializeListParams({ q: "rice", sort: "relevance" })).toBe("q=rice")
  })

  it("leaves out the sort that is the page default", () => {
    expect(serializeListParams({ sort: "shuffle" }, { defaultSort: "shuffle" })).toBe("")
    expect(serializeListParams({ sort: "newest" }, { defaultSort: "shuffle" })).toBe("sort=newest")
  })

  it("writes keys in a fixed order with sorted lists", () => {
    const text = serializeListParams({ page: 2, brand: ["b2", "b1"], q: "rice", priceMax: 500, inStock: true, sort: "price_desc", attr: ["a:b"] })
    expect(text).toBe("q=rice&sort=price_desc&price_max=500&in_stock=true&brand=b1,b2&attr=a:b&page=2")
  })

  it("round trips: parse(serialise(x)) equals x for a normalised state", () => {
    const state = { ...emptyListParams, q: "dal", sort: "price_asc" as const, page: 4, pageSize: 48 as const, priceMin: 10, priceMax: 90, inStock: true, organic: true, deals: true, brand: ["b1", "b2"], attr: ["a:v"] }
    expect(parse(serializeListParams(state))).toEqual(state)
  })

  it("gives the same string for equivalent states", () => {
    expect(serializeListParams(parse("brand=b2,b1&q=%20rice"))).toBe(serializeListParams(parse("q=rice&brand=b1,b2,b1")))
  })
})

describe("toApiQuery and activeFilterCount", () => {
  it("always sends page and pageSize and passes the extras first", () => {
    expect(toApiQuery(emptyListParams, { category: "veg" }).toString()).toBe("category=veg&page=1&pageSize=24")
    expect(toApiQuery({ ...emptyListParams, q: "rice", brand: ["b1", "b2"] }).toString()).toBe("q=rice&brand=b1%2Cb2&page=1&pageSize=24")
  })

  it("counts price once and each other filter", () => {
    expect(activeFilterCount({ ...emptyListParams, priceMin: 1, priceMax: 5, inStock: true, brand: ["a", "b"], attr: ["a:b"] })).toBe(5)
    expect(activeFilterCount(emptyListParams)).toBe(0)
  })
})
