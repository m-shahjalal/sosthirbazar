import { normalizeDigits } from "./list-params"

/** URL state of the product listing (/products): category, search, sort, deals-only and page. The server renders from it, links change it. */

export const LISTING_SORTS = ["featured", "price_asc", "price_desc", "discount"] as const
export type ListingSort = (typeof LISTING_SORTS)[number]
/** Products per page on the listing (and the cap on the home "all products" teaser). */
export const LISTING_PAGE_SIZE = 20
export const LISTING_PATH = "/products"

export interface ListingState {
  q: string
  /** Category slug (any depth); empty means all products. */
  category: string
  /** Home collection slug: lists the collection's products (an alternative to a category). */
  collection: string
  sort: ListingSort
  deals: boolean
  /** Taka; null means no bound. */
  priceMin: number | null
  priceMax: number | null
  inStock: boolean
  page: number
}

type Input = Record<string, string | string[] | undefined>
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

/** A price in taka from user text or a URL value (Bangla or Latin digits); null for anything that is not a whole amount. */
export function parsePrice(raw: string | string[] | undefined): number | null {
  const text = normalizeDigits((one(raw) ?? "").trim())
  if (!/^\d{1,8}$/.test(text)) return null
  return Number(text)
}

const flag = (raw: string | string[] | undefined) => one(raw) === "true" || one(raw) === "1"

/** Forgiving parse: anything unknown falls back to the default. */
export function parseListing(input: Input): ListingState {
  const sort = LISTING_SORTS.find((candidate) => candidate === one(input.sort)) ?? "featured";
  const page = Number(one(input.page));
  let priceMin = parsePrice(input.price_min)
  let priceMax = parsePrice(input.price_max)
  if (priceMin !== null && priceMax !== null && priceMin > priceMax) [priceMin, priceMax] = [priceMax, priceMin]
  return {
    q: (one(input.q) ?? "").replace(/\s+/g, " ").trim().slice(0, 100),
    category: (one(input.category) ?? "").trim().slice(0, 200),
    collection: (one(input.collection) ?? "").trim().slice(0, 200),
    sort,
    deals: one(input.deals) === "true",
    priceMin,
    priceMax,
    inStock: flag(input.in_stock),
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  }
}

/**
 * The page to redirect to when the `page` in the URL is not a valid one of `pageCount` pages (below 1, not a whole number, or past
 * the last), or null when it is fine or absent. A reader who followed an old link lands on the nearest page that exists.
 */
export function pageRedirect(raw: string | string[] | undefined, pageCount: number): number | null {
  const value = one(raw);
  if (value === undefined) return null;
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) return 1;
  const last = Math.max(1, pageCount);
  return page > last ? last : null;
}

/** Canonical href: defaults left out, page 1 never written, fixed key order. */
export function listingHref(state: Partial<ListingState> = {}): string {
  const out = new URLSearchParams()
  if (state.q) out.set("q", state.q)
  if (state.category) out.set("category", state.category)
  if (state.collection) out.set("collection", state.collection)
  if (state.sort && state.sort !== "featured") out.set("sort", state.sort)
  if (state.deals) out.set("deals", "true")
  if (state.priceMin != null) out.set("price_min", String(state.priceMin))
  if (state.priceMax != null) out.set("price_max", String(state.priceMax))
  if (state.inStock) out.set("in_stock", "1")
  if (state.page && state.page > 1) out.set("page", String(state.page))
  const query = out.toString()
  return query ? `${LISTING_PATH}?${query}` : LISTING_PATH
}

/** How many filters narrow the list (search, category, collection, deals, price range, in stock); sort and page do not count. */
export const activeFilters = (state: ListingState) => Number(Boolean(state.q)) + Number(Boolean(state.category)) + Number(Boolean(state.collection)) + Number(state.deals) + Number(state.priceMin !== null || state.priceMax !== null) + Number(state.inStock)

/** Page numbers to show: first, last, and two around the current one, with `null` for a gap. */
export function pageWindow(page: number, count: number): (number | null)[] {
  const wanted = new Set([1, count, page - 1, page, page + 1].filter((n) => n >= 1 && n <= count))
  const sorted = [...wanted].sort((a, b) => a - b)
  const out: (number | null)[] = []
  sorted.forEach((n, index) => {
    const previous = sorted[index - 1]
    if (previous !== undefined && n - previous > 1) out.push(null)
    out.push(n)
  })
  return out
}
