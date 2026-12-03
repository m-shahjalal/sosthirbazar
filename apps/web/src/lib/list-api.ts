import type { ListQuery } from "@sosthirbazar/contracts/list-query"

/**
 * Turns a table's list query into the API's query string:
 * `?page=2&pageSize=20&sort=price.desc&q=…&status=active,draft`.
 * The filter named `searchId` becomes `q`; every other filter is a comma separated facet.
 */
export function toApiQuery<S extends string, F extends string>(query: ListQuery<S, F>, searchId?: F): string {
  const params = new URLSearchParams()
  params.set("page", String(query.page))
  params.set("pageSize", String(query.pageSize))
  if (query.sort.length > 0) params.set("sort", query.sort.map(({ id, desc }) => `${id}.${desc ? "desc" : "asc"}`).join(","))
  for (const [id, values] of Object.entries(query.filters) as [F, string[] | undefined][]) {
    if (!values || values.length === 0) continue
    if (id === searchId) {
      const text = values[0]?.trim()
      if (text) params.set("q", text)
    } else {
      params.set(id, values.join(","))
    }
  }
  return params.toString()
}

/** Every page of a list, for exports. Stops at `limit` rows. */
export async function fetchAllPages<T>(
  load: (page: number) => Promise<{ rows: T[]; total: number }>,
  limit = 5000,
): Promise<T[]> {
  const rows: T[] = []
  for (let page = 1; rows.length < limit; page++) {
    const result = await load(page)
    rows.push(...result.rows)
    if (rows.length >= result.total || result.rows.length === 0) break
  }
  return rows
}
