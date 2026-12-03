import type { ListQuery } from "@sosthirbazar/contracts/list-query";
import { I18nProvider, type Locale } from "@sosthirbazar/i18n";
import { render } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { DataTableColumnHeader } from "./data-table-column-header";
import { getSelectColumn } from "./data-table-columns";
import type { DataTableColumnDef } from "./features";
import { type DataTableApi, useDataTable } from "./use-data-table";

export interface Row {
  id: string;
  name: string;
  status: string;
}

export type SortId = "name" | "status";
export type FilterId = "q" | "status";
export type Query = ListQuery<SortId, FilterId>;

export const baseQuery: Query = { page: 1, pageSize: 10, sort: [], filters: {} };

export function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `r${index + 1}`,
    name: `Name ${index + 1}`,
    status: index % 2 === 0 ? "open" : "closed",
  }));
}

export const columns: DataTableColumnDef<Row>[] = [
  getSelectColumn<Row>(),
  {
    accessorKey: "name",
    id: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "Name" },
  },
  {
    accessorKey: "status",
    id: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "Status" },
  },
];

export interface HarnessProps {
  all?: Row[];
  initialQuery?: Query;
  pending?: boolean;
  total?: number;
  initialHidden?: readonly string[];
  onQuery?: (next: Query) => void;
  children: (api: DataTableApi<Row, SortId, FilterId>) => ReactNode;
}

/** Holds the query like a page would, and serves the current page of `all` as rows. */
export function Harness({
  all = makeRows(25),
  initialQuery = baseQuery,
  pending,
  total,
  initialHidden,
  onQuery,
  children,
}: HarnessProps) {
  const [query, setQuery] = useState<Query>(initialQuery);
  const start = (query.page - 1) * query.pageSize;
  const api = useDataTable<Row, SortId, FilterId>({
    columns,
    rows: all.slice(start, start + query.pageSize),
    total: total ?? all.length,
    query,
    getRowId: (row) => row.id,
    onQueryChange: (next) => {
      onQuery?.(next);
      setQuery(next);
    },
    ...(pending === undefined ? {} : { pending }),
    ...(initialHidden === undefined ? {} : { initialHidden }),
  });
  return <>{children(api)}</>;
}

export function renderWithLocale(ui: ReactNode, locale: Locale = "en") {
  return render(<I18nProvider locale={locale}>{ui}</I18nProvider>);
}
