import {
  type ListQuery,
  lastPage,
  type PageSize,
  withFilters,
  withPageSize,
} from "@sosthirbazar/contracts/list-query";
import {
  type ColumnDef,
  type ColumnVisibilityState,
  functionalUpdate,
  type RowData,
  type RowSelectionState,
  type SortingState,
  useTable,
} from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type DataTableFeatures, type DataTableInstance, dataTableFeatures } from "./features";

export const maxSortColumns = 3;

export interface UseDataTableOptions<TRow extends RowData, S extends string, F extends string> {
  columns: ColumnDef<DataTableFeatures, TRow>[];
  rows: TRow[];
  /** Total number of rows matching the query on the server, across all pages. */
  total: number;
  query: ListQuery<S, F>;
  onQueryChange: (next: ListQuery<S, F>) => void;
  getRowId: (row: TRow) => string;
  /** True while a request for the current query is in flight. */
  pending?: boolean;
  /** Ids of columns that start hidden. */
  initialHidden?: readonly string[];
}

export interface DataTableApi<TRow extends RowData, S extends string, F extends string> {
  table: DataTableInstance<TRow>;
  query: ListQuery<S, F>;
  total: number;
  pageCount: number;
  pending: boolean;
  /** Replaces the query as is. Prefer the helpers below, which reset the page. */
  setQuery: (next: ListQuery<S, F>) => void;
  /** Goes to a page; values outside 1..pageCount are clamped. */
  setPage: (page: number) => void;
  setPageSize: (pageSize: PageSize) => void;
  setFilters: (filters: Partial<Record<F, string[]>>) => void;
  setSort: (sort: ListQuery<S, F>["sort"]) => void;
  /** Ids of every selected row, including rows on other pages. */
  selectedIds: string[];
  selectedCount: number;
  clearSelection: () => void;
}

const noHidden: readonly string[] = [];

function toVisibility(hidden: readonly string[]): ColumnVisibilityState {
  return Object.fromEntries(hidden.map((id) => [id, false]));
}

export function useDataTable<TRow extends RowData, S extends string, F extends string>({
  columns,
  rows,
  total,
  query,
  onQueryChange,
  getRowId,
  pending = false,
  initialHidden = noHidden,
}: UseDataTableOptions<TRow, S, F>): DataTableApi<TRow, S, F> {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(() =>
    toVisibility(initialHidden),
  );

  const pageCount = lastPage(total, query.pageSize);

  const onQueryChangeRef = useRef(onQueryChange);
  useEffect(() => {
    onQueryChangeRef.current = onQueryChange;
  }, [onQueryChange]);

  // A page past the end (rows were removed, the filter narrowed) is clamped once data settles.
  useEffect(() => {
    if (!pending && query.page > pageCount) {
      onQueryChangeRef.current({ ...query, page: pageCount });
    }
  }, [pending, query, pageCount]);

  const sorting = useMemo<SortingState>(
    () => query.sort.map(({ id, desc }) => ({ id, desc })),
    [query.sort],
  );

  const setSort = useCallback(
    (sort: ListQuery<S, F>["sort"]) => {
      onQueryChangeRef.current({ ...query, page: 1, sort: sort.slice(-maxSortColumns) });
    },
    [query],
  );

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: rows,
    getRowId,
    manualSorting: true,
    enableMultiSort: true,
    maxMultiSortColCount: maxSortColumns,
    state: { sorting, rowSelection, columnVisibility },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    onSortingChange: (updater) => {
      const next = functionalUpdate(updater, sorting);
      const known = next.flatMap(({ id, desc }) =>
        table.getColumn(id)?.getCanSort() ? [{ id, desc }] : [],
      );
      setSort(known.flatMap(({ id, desc }) => toSortEntry<S>(id, desc)));
    },
  });

  const setPage = useCallback(
    (page: number) => {
      const clamped = Math.min(Math.max(1, Math.trunc(page)), pageCount);
      if (clamped !== query.page) onQueryChangeRef.current({ ...query, page: clamped });
    },
    [query, pageCount],
  );

  const setPageSize = useCallback(
    (pageSize: PageSize) => onQueryChangeRef.current(withPageSize(query, pageSize)),
    [query],
  );

  const setFilters = useCallback(
    (filters: Partial<Record<F, string[]>>) =>
      onQueryChangeRef.current(withFilters(query, filters)),
    [query],
  );

  const setQuery = useCallback((next: ListQuery<S, F>) => onQueryChangeRef.current(next), []);

  const selectedIds = useMemo(
    () => Object.entries(rowSelection).flatMap(([id, on]) => (on ? [id] : [])),
    [rowSelection],
  );

  const clearSelection = useCallback(() => setRowSelection({}), []);

  return {
    table,
    query,
    total,
    pageCount,
    pending,
    setQuery,
    setPage,
    setPageSize,
    setFilters,
    setSort,
    selectedIds,
    selectedCount: selectedIds.length,
    clearSelection,
  };
}

/**
 * Sort ids come from the table's own column ids, which the caller declares as the sort ids of the
 * query, so a string that passed the column check is a valid `S`.
 */
export function toSortEntry<S extends string>(
  id: string,
  desc: boolean,
): { id: S; desc: boolean }[] {
  return [{ id: id as S, desc }];
}
