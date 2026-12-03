/**
 * The URL is the source of truth for a product list (category, collection and search pages): this parses and writes it.
 * Parsing is forgiving (Bangla digits, repeated or malformed values, out of range numbers fall back to the default);
 * serialising writes a canonical query string with keys in a fixed order and every default left out, so two states that
 * mean the same thing have the same URL (one canonical URL per page for search engines and for the cache).
 */

export const SORTS = ["relevance", "manual", "best_selling", "price_asc", "price_desc", "newest", "shuffle", "discount"] as const
export type Sort = (typeof SORTS)[number]

export const PAGE_SIZES = [24, 48] as const
export const MAX_PAGE = 200
export const MAX_QUERY_LENGTH = 100
export const MAX_BRANDS = 20

export interface ListParams {
  q: string
  /** null means the default of the page (relevance with a query, otherwise the page's own default). */
  sort: Sort | null
  page: number
  pageSize: (typeof PAGE_SIZES)[number]
  /** Taka. */
  priceMin: number | null
  priceMax: number | null
  inStock: boolean
  organic: boolean
  deals: boolean
  /** Brand attribute value ids. */
  brand: string[]
  /** `attributeId:valueId` pairs. */
  attr: string[]
}

export const emptyListParams: ListParams = { q: "", sort: null, page: 1, pageSize: 24, priceMin: null, priceMax: null, inStock: false, organic: false, deals: false, brand: [], attr: [] }

const BN_DIGITS = "০১২৩৪৫৬৭৮৯"

/** Bangla digits to ASCII digits, and the Bangla decimal and thousands marks to `.` and nothing. */
export function normalizeDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String(BN_DIGITS.indexOf(digit))).replace(/[,،]/g, "").replace(/[٫]/g, ".")
}

type Input = URLSearchParams | Record<string, string | string[] | undefined>

function first(input: Input, key: string): string | undefined {
  if (input instanceof URLSearchParams) return input.get(key) ?? undefined
  const value = input[key]
  return Array.isArray(value) ? value[0] : value
}

function parseInteger(raw: string | undefined, min: number, max: number): number | null {
  if (raw === undefined) return null
  const text = normalizeDigits(raw.trim())
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  return value >= min && value <= max ? value : null
}

function parseList(raw: string | undefined, valid: (item: string) => boolean, max: number): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  for (const part of raw.split(",")) {
    const item = part.trim()
    if (item && valid(item)) seen.add(item)
    if (seen.size >= max) break
  }
  return [...seen].sort()
}

const idLike = (item: string) => /^[A-Za-z0-9_-]{1,64}$/.test(item)
const attrLike = (item: string) => /^[A-Za-z0-9_-]{1,64}:[A-Za-z0-9_-]{1,64}$/.test(item)
const flag = (raw: string | undefined) => raw === "true" || raw === "1"

export function parseListParams(input: Input): ListParams {
  const q = (first(input, "q") ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH)
  const sortRaw = first(input, "sort")
  const sort = SORTS.find((candidate) => candidate === sortRaw) ?? null
  const size = parseInteger(first(input, "pageSize"), 1, 1000)
  let priceMin = parseInteger(first(input, "price_min"), 0, 10_000_000)
  let priceMax = parseInteger(first(input, "price_max"), 0, 10_000_000)
  if (priceMin !== null && priceMax !== null && priceMin > priceMax) [priceMin, priceMax] = [priceMax, priceMin]
  return {
    q,
    sort,
    page: parseInteger(first(input, "page"), 1, MAX_PAGE) ?? 1,
    pageSize: size === 48 ? 48 : 24,
    priceMin,
    priceMax,
    inStock: flag(first(input, "in_stock")),
    organic: flag(first(input, "organic")),
    deals: flag(first(input, "deals")),
    brand: parseList(first(input, "brand"), idLike, MAX_BRANDS),
    attr: parseList(first(input, "attr"), attrLike, 40),
  }
}

/**
 * The canonical query string, without the leading `?` (empty when everything is a default).
 * `defaultSort` is the page's own default; a sort equal to it is left out. A page number is never written for page 1.
 */
export function serializeListParams(params: Partial<ListParams>, options: { defaultSort?: Sort } = {}): string {
  const p = { ...emptyListParams, ...params }
  const out = new URLSearchParams()
  const q = p.q.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH)
  if (q) out.set("q", q)
  const implicit = options.defaultSort ?? (q ? "relevance" : "newest")
  if (p.sort && p.sort !== implicit) out.set("sort", p.sort)
  if (p.priceMin !== null) out.set("price_min", String(p.priceMin))
  if (p.priceMax !== null) out.set("price_max", String(p.priceMax))
  if (p.inStock) out.set("in_stock", "true")
  if (p.organic) out.set("organic", "true")
  if (p.deals) out.set("deals", "true")
  if (p.brand.length > 0) out.set("brand", [...new Set(p.brand)].sort().join(","))
  if (p.attr.length > 0) out.set("attr", [...new Set(p.attr)].sort().join(","))
  if (p.pageSize === 48) out.set("pageSize", "48")
  if (p.page > 1) out.set("page", String(Math.min(p.page, MAX_PAGE)))
  return out.toString().replace(/%3A/g, ":").replace(/%2C/g, ",")
}

/** The query the API takes for the same state: every value explicit, `page` and `pageSize` always sent. */
export function toApiQuery(params: ListParams, extra: Record<string, string | undefined> = {}): URLSearchParams {
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(extra)) if (value) out.set(key, value)
  if (params.q) out.set("q", params.q)
  if (params.sort) out.set("sort", params.sort)
  if (params.priceMin !== null) out.set("price_min", String(params.priceMin))
  if (params.priceMax !== null) out.set("price_max", String(params.priceMax))
  if (params.inStock) out.set("in_stock", "true")
  if (params.organic) out.set("organic", "true")
  if (params.deals) out.set("deals", "true")
  if (params.brand.length > 0) out.set("brand", params.brand.join(","))
  if (params.attr.length > 0) out.set("attr", params.attr.join(","))
  out.set("page", String(params.page))
  out.set("pageSize", String(params.pageSize))
  return out
}

/** How many filters are active (not counting sort, page and the text query). Used for the "Filters (3)" button. */
export function activeFilterCount(params: ListParams): number {
  return (params.priceMin !== null || params.priceMax !== null ? 1 : 0) + Number(params.inStock) + Number(params.organic) + Number(params.deals) + params.brand.length + params.attr.length
}
