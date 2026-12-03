import { toast } from "@sosthirbazar/ui/overlays";
import {
  createLocalStorageViews,
  DataTable,
  DataTableActionBar,
  type DataTableColumnDef,
  DataTableColumnHeader,
  DataTableExportButton,
  DataTablePagination,
  DataTableSavedViews,
  DataTableToolbar,
  DataTableViewOptions,
  getSelectColumn,
  toCsv,
  useDataTable,
} from "@sosthirbazar/ui/table";
import { getRouteApi, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";

const Route = getRouteApi("/dev/table");

import { useMemo } from "react";
import { queryRows, type SampleRow, statuses } from "./sample-list";
import { listSearch } from "./sample-list-search";

const views = createLocalStorageViews("dev-table-views", (input) => {
  const query = listSearch.toQuery(
    typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {},
  );
  return query;
});

export function SampleTable() {
  const search = Route.useSearch();
  const data = Route.useLoaderData();
  const navigate = useNavigate({ from: "/dev/table" });
  const router = useRouter();
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  const query = listSearch.toQuery(search);
  const withSource = (next: ReturnType<typeof listSearch.toSearch>) =>
    search.source ? { ...next, source: search.source } : next;
  const columns = useMemo<DataTableColumnDef<SampleRow>[]>(
    () => [
      getSelectColumn<SampleRow>(),
      {
        id: "name",
        meta: { label: "Name" },
        accessorKey: "name",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
        enableSorting: true,
        enableHiding: false,
      },
      {
        id: "status",
        meta: { label: "Status" },
        accessorKey: "status",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => <span data-status>{row.original.status}</span>,
      },
      {
        id: "amount",
        meta: { label: "Amount" },
        accessorKey: "amount",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" />,
        enableSorting: true,
      },
    ],
    [],
  );
  const api = useDataTable({
    columns,
    rows: data.rows,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.id,
    onQueryChange: (next) => void navigate({ search: withSource(listSearch.toSearch(next)) }),
  });
  return (
    <main className="ui-container grid gap-4 py-6" data-showcase="table">
      <h1 className="font-semibold text-xl">Sample table</h1>
      <DataTableToolbar
        api={api}
        searchId="name"
        searchLabel="Search names"
        filters={[
          {
            id: "status",
            label: "Status",
            multiple: true,
            options: statuses.map((value) => ({ value, label: value })),
          },
        ]}
      >
        <DataTableViewOptions table={api.table} />
        <DataTableSavedViews
          adapter={views}
          query={query}
          onQueryChange={(next) => void navigate({ search: withSource(listSearch.toSearch(next)) })}
        />
        <DataTableExportButton
          query={query}
          selectedIds={api.selectedIds}
          exporter={(current, ids) => {
            const all = queryRows({ ...current, page: 1, pageSize: 100 }).rows;
            const rows = ids?.length ? all.filter((row) => ids.includes(row.id)) : all;
            const csv = toCsv(rows, [
              { header: "Name", value: (row) => row.name },
              { header: "Status", value: (row) => row.status },
              { header: "Amount", value: (row) => String(row.amount) },
            ]);
            const link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
            link.download = "items.csv";
            link.click();
            URL.revokeObjectURL(link.href);
          }}
        />
      </DataTableToolbar>
      <DataTable
        api={api}
        label="Items"
        loading={pending}
        error={data.failed}
        onRetry={() => void router.invalidate()}
      />
      <DataTablePagination api={api} />
      <DataTableActionBar
        api={api}
        actions={[
          {
            id: "archive",
            label: "Archive",
            onAction: async (ids: string[]) => {
              await new Promise((resolve) => setTimeout(resolve, 200));
              toast.success(`Archived ${ids.length}`);
            },
          },
        ]}
      />
    </main>
  );
}
