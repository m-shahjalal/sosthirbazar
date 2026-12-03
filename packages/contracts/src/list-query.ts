import { z } from "zod";

export const pageSizes = [10, 20, 50, 100] as const;
export type PageSize = (typeof pageSizes)[number];

export interface ListQuery<S extends string = string, F extends string = string> {
  page: number;
  pageSize: PageSize;
  sort: { id: S; desc: boolean }[];
  filters: Partial<Record<F, string[]>>;
}

/** URL form of a query: values equal to the default are left out. */
export interface ListSearch<S extends string = string, F extends string = string> {
  page?: number;
  pageSize?: PageSize;
  sort?: { id: S; desc: boolean }[];
  filters?: Partial<Record<F, string[]>>;
}

const pageSchema = z.int().min(1).catch(1);
const pageSizeSchema = z.literal(pageSizes).catch(20);

export function createListQuery<const S extends string, const F extends string>(allowed: {
  sortIds: readonly S[];
  filterIds: readonly F[];
}) {
  const isSortId = (value: unknown): value is S => allowed.sortIds.some((id) => id === value);
  const isFilterId = (value: unknown): value is F => allowed.filterIds.some((id) => id === value);

  const sortSchema = z
    .array(z.object({ id: z.custom<S>(isSortId), desc: z.boolean() }))
    .max(3)
    .refine((sort) => new Set(sort.map(({ id }) => id)).size === sort.length)
    .catch([]);
  const valuesSchema = z.array(z.string()).max(50);

  function parseFilters(input: unknown): Partial<Record<F, string[]>> {
    if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
    const filters: Partial<Record<F, string[]>> = {};
    for (const [id, values] of Object.entries(input)) {
      const result = valuesSchema.safeParse(values);
      if (!isFilterId(id) || !result.success) return {};
      filters[id] = result.data;
    }
    return filters;
  }

  return {
    parse(input: unknown): ListQuery<S, F> {
      const source: Record<string, unknown> =
        typeof input === "object" && input !== null ? { ...input } : {};
      return {
        page: pageSchema.parse(source.page),
        pageSize: pageSizeSchema.parse(source.pageSize),
        sort: sortSchema.parse(source.sort),
        filters: parseFilters(source.filters),
      };
    },
    toSearch(query: ListQuery<S, F>): ListSearch<S, F> {
      const search: ListSearch<S, F> = {};
      if (query.page !== 1) search.page = query.page;
      if (query.pageSize !== 20) search.pageSize = query.pageSize;
      if (query.sort.length > 0) search.sort = query.sort;
      const filters = allowed.filterIds.flatMap((id) => {
        const values = query.filters[id];
        return values && values.length > 0 ? [[id, values] as const] : [];
      });
      if (filters.length > 0) {
        search.filters = Object.fromEntries(filters) as Partial<Record<F, string[]>>;
      }
      return search;
    },
  };
}

export function withFilters<S extends string, F extends string>(
  query: ListQuery<S, F>,
  filters: Partial<Record<F, string[]>>,
): ListQuery<S, F> {
  return { ...query, page: 1, filters };
}

export function withPageSize<S extends string, F extends string>(
  query: ListQuery<S, F>,
  pageSize: PageSize,
): ListQuery<S, F> {
  return { ...query, page: 1, pageSize };
}

export function lastPage(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
