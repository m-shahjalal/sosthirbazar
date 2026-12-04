import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@bagdad/ui/elements/empty"
import { ListPage, ListPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { DataTable, type DataTableColumnDef, DataTableColumnHeader, DataTablePagination, DataTableToolbar, DataTableViewOptions, useDataTable } from "@bagdad/ui/table"
import { createFileRoute, Link, redirect, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { UsersIcon } from "lucide-react"
import { useMemo } from "react"

import { LoadError, RefreshButton } from "../components/shared"
import { api } from "../lib/api"
import { useFormat } from "../lib/format"
import { toApiQuery } from "../lib/list-api"
import { createListSearch } from "../lib/list-search"

interface CustomerRow {
  id: string
  name: string
  phone: string
  email: string | null
  status: "active" | "blocked"
  orderCount: number
  totalSpend: number
  lastOrderAt: string | null
}

const listSearch = createListSearch({
  sortIds: ["name", "orders", "spend", "lastOrder"],
  filterIds: ["q", "status", "hasOrders"],
})

export const Route = createFileRoute("/customers/")({
  staticData: { crumbs: [{ section: "sales", label: "admin.nav.customers" }] },
  validateSearch: listSearch.validateSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search)
    const result = await api.get<{ rows: CustomerRow[]; total: number; all: number; facets: { status: Record<string, number>; hasOrders: Record<string, number> } }>(
      `/admin/customers?${toApiQuery(query, "q")}`,
    )
    const target = listSearch.redirectSearch(query, result.total)
    if (target) throw redirect({ to: "/customers", search: target, replace: true })
    return result
  },
  pendingComponent: ListPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: CustomersPage,
})

function CustomersPage() {
  const t = useTranslations("admin.customers")
  const format = useFormat()
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/customers/" })
  const router = useRouter()
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const query = listSearch.toQuery(search)

  const columns = useMemo<DataTableColumnDef<CustomerRow>[]>(
    () => [
      {
        id: "name",
        meta: { label: t("name") },
        accessorKey: "name",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("name")} />,
        enableSorting: true,
        enableHiding: false,
        cell: ({ row }) => (
          <Link to="/customers/$customerId" params={{ customerId: row.original.id }} aria-label={t("open", { name: row.original.name })} className="flex min-w-0 flex-col hover:underline">
            <span className="truncate font-medium">{row.original.name}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{format.phone(row.original.phone)}</span>
          </Link>
        ),
      },
      {
        id: "orders",
        meta: { label: t("orders") },
        accessorKey: "orderCount",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("orders")} />,
        enableSorting: true,
        cell: ({ row }) => <span className="tabular-nums">{format.number(row.original.orderCount)}</span>,
      },
      {
        id: "spend",
        meta: { label: t("spend") },
        accessorKey: "totalSpend",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("spend")} />,
        enableSorting: true,
        cell: ({ row }) => <span className="font-medium tabular-nums">{format.money(row.original.totalSpend)}</span>,
      },
      {
        id: "lastOrder",
        meta: { label: t("lastOrder") },
        accessorKey: "lastOrderAt",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("lastOrder")} />,
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">{row.original.lastOrderAt ? format.date(row.original.lastOrderAt) : t("never")}</span>
        ),
      },
      {
        id: "status",
        meta: { label: t("status") },
        accessorKey: "status",
        header: t("status"),
        enableSorting: false,
        cell: ({ row }) => <Badge variant={row.original.status === "blocked" ? "destructive" : "secondary"}>{t(row.original.status)}</Badge>,
      },
    ],
    [t, format],
  )

  const tableApi = useDataTable({
    columns,
    rows: data.rows,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.id,
    onQueryChange: (next) => void navigate({ search: listSearch.toSearch(next) }),
  })

  return (
    <ListPage
      header={<PageHeader title={t("title")} description={t("description", { count: data.all })} actions={<RefreshButton />} />}
      toolbar={
        data.all > 0 ? (
          <DataTableToolbar
            api={tableApi}
            searchId="q"
            searchLabel={t("search")}
            searchPlaceholder={t("search")}
            filters={[
              {
                id: "status",
                label: t("status"),
                multiple: true,
                options: (["active", "blocked"] as const).map((value) => ({ value, label: t(value), count: data.facets.status[value] ?? 0 })),
              },
              {
                id: "hasOrders",
                label: t("orderFilter"),
                multiple: false,
                options: [
                  { value: "1", label: t("withOrders"), count: data.facets.hasOrders["1"] ?? 0 },
                  { value: "0", label: t("withoutOrders"), count: data.facets.hasOrders["0"] ?? 0 },
                ],
              },
            ]}
          >
            <DataTableViewOptions table={tableApi.table} />
          </DataTableToolbar>
        ) : null
      }
      table={
        data.all > 0 ? (
          <DataTable api={tableApi} label={t("tableLabel")} loading={pending} onRetry={() => void router.invalidate()} />
        ) : (
          <Empty className="min-h-80 border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t("empty")}</EmptyTitle>
              <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      }
      pagination={data.all > 0 ? <DataTablePagination api={tableApi} /> : null}
    />
  )
}

