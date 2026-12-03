import {
  createListQuery,
  type ListQuery,
  type ListSearch,
  lastPage,
} from "@sosthirbazar/contracts/list-query";

/** Connects a list's URL state to TanStack Router. */
export function createListSearch<const S extends string, const F extends string>(allowed: {
  sortIds: readonly S[];
  filterIds: readonly F[];
}) {
  const list = createListQuery(allowed);
  return {
    /** Route `validateSearch`: invalid fields are dropped and defaults are omitted. */
    validateSearch: (input: Record<string, unknown>): ListSearch<S, F> =>
      list.toSearch(list.parse(input)),
    toQuery: (search: ListSearch<S, F>): ListQuery<S, F> => list.parse(search),
    toSearch: list.toSearch,
    /** Search to redirect to when the page is beyond the last one. */
    redirectSearch(query: ListQuery<S, F>, total: number): ListSearch<S, F> | undefined {
      const last = lastPage(total, query.pageSize);
      return query.page > last ? list.toSearch({ ...query, page: last }) : undefined;
    },
  };
}
