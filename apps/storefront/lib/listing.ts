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
  page: number
}

type Input = Record<string, string | string[] | undefined>
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

/** Forgiving parse: anything unknown falls back to the default. */
export function parseListing(input: Input): ListingState {
  const sort = LISTING_SORTS.find((candidate) => candidate === one(input.sort)) ?? "featured";
  const page = Number(one(input.page));
  return {
    q: (one(input.q) ?? "").replace(/\s+/g, " ").trim().slice(0, 100),
    category: (one(input.category) ?? "").trim().slice(0, 200),
    collection: (one(input.collection) ?? "").trim().slice(0, 200),
    sort,
    deals: one(input.deals) === "true",
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  }
}

/** Canonical href: defaults left out, page 1 never written, fixed key order. */
export function listingHref(state: Partial<ListingState> = {}): string {
  const out = new URLSearchParams()
  if (state.q) out.set("q", state.q)
  if (state.category) out.set("category", state.category)
  if (state.collection) out.set("collection", state.collection)
  if (state.sort && state.sort !== "featured") out.set("sort", state.sort)
  if (state.deals) out.set("deals", "true")
  if (state.page && state.page > 1) out.set("page", String(state.page))
  const query = out.toString()
  return query ? `${LISTING_PATH}?${query}` : LISTING_PATH
}

/** How many filters narrow the list (search, category, deals); sort and page do not count. */
export const activeFilters = (state: ListingState) => Number(Boolean(state.q)) + Number(Boolean(state.category)) + Number(Boolean(state.collection)) + Number(state.deals)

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
