import { useTranslations } from "@bagdad/i18n"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@bagdad/ui/elements/empty"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { ListPage, ListPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import {
  DataTable,
  type DataTableColumnDef,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  useDataTable,
} from "@bagdad/ui/table"
import { createFileRoute, Link, redirect, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { CheckIcon, ChevronRightIcon, ClipboardListIcon, PlusIcon } from "lucide-react"
import { useMemo, useState } from "react"

import {
  LoadError,
  forwardStatus,
  type OrderStatus,
  OrderStatusBadge,
  orderStatuses,
  PaymentStatusBadge,
  RefreshButton,
} from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useFormat } from "../lib/format"
import { toApiQuery } from "../lib/list-api"
import { createListSearch } from "../lib/list-search"

interface AdminOrder {
  id: string
  orderNumber: string
  channel: string
  customerName: string
  customerPhone: string
  orderStatus: OrderStatus
  paymentStatus: string
  totalAmount: number
  placedAt: string
  itemCount: number
  allowedTransitions: string[]
}


const listSearch = createListSearch({
  sortIds: ["placedAt", "amount"],
  filterIds: ["q", "status", "payment", "awaitingPayment"],
})

export const Route = createFileRoute("/orders/")({
  staticData: { crumbs: [{ section: "sales", label: "admin.nav.orders" }] },
  validateSearch: listSearch.validateSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search)
    const result = await api.get<{
      orders: AdminOrder[]
      total: number
      all: number
      facets: { status: Record<string, number>; payment: Record<string, number>; awaitingPayment: Record<string, number> }
    }>(`/admin/orders?${toApiQuery(query, "q")}`)
    const target = listSearch.redirectSearch(query, result.total)
    if (target) throw redirect({ to: "/orders", search: target, replace: true })
    return result
  },
  pendingComponent: ListPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: OrdersPage,
})

function OrdersPage() {
  const t = useTranslations("admin.orders")
  const common = useTranslations("admin.common")
  const statusLabel = useTranslations("admin.orderStatus")
  const paymentLabel = useTranslations("admin.paymentStatus")
  const format = useFormat()
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/orders/" })
  const router = useRouter()
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const query = listSearch.toQuery(search)
  const [updating, setUpdating] = useState<string | null>(null)
  const canWrite = usePermission("order.write")

  async function advance(order: AdminOrder) {
    const next = forwardStatus(order.allowedTransitions)
    if (!next) return
    setUpdating(order.id)
    try {
      await api.patch(`/admin/orders/${order.id}/status`, { orderStatus: next })
      toast.success(t("updated", { number: order.orderNumber, status: statusLabel(next) }))
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("updateFailed"))
    } finally {
      setUpdating(null)
    }
  }

  const columns = useMemo<DataTableColumnDef<AdminOrder>[]>(
    () => [
      {
        id: "number",
        meta: { label: t("number") },
        accessorKey: "orderNumber",
        header: t("number"),
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <Link
            to="/orders/$orderId"
            params={{ orderId: row.original.id }}
            className="font-medium tabular-nums hover:underline"
          >
            {row.original.orderNumber}
          </Link>
        ),
      },
      {
        id: "customer",
        meta: { label: t("customer") },
        accessorKey: "customerName",
        header: t("customer"),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{row.original.customerName}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{row.original.customerPhone}</span>
          </div>
        ),
      },
      {
        id: "items",
        meta: { label: t("items") },
        accessorKey: "itemCount",
        header: t("items"),
        enableSorting: false,
        cell: ({ row }) => <span className="tabular-nums">{format.number(row.original.itemCount)}</span>,
      },
      {
        id: "amount",
        meta: { label: t("amount") },
        accessorKey: "totalAmount",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("amount")} />,
        enableSorting: true,
        cell: ({ row }) => <span className="font-medium tabular-nums">{format.money(row.original.totalAmount)}</span>,
      },
      {
        id: "status",
        meta: { label: common("status") },
        accessorKey: "orderStatus",
        header: common("status"),
        enableSorting: false,
        cell: ({ row }) => <OrderStatusBadge status={row.original.orderStatus} />,
      },
      {
        id: "payment",
        meta: { label: t("payment") },
        accessorKey: "paymentStatus",
        header: t("payment"),
        enableSorting: false,
        cell: ({ row }) => <PaymentStatusBadge status={row.original.paymentStatus} />,
      },
      {
        id: "placedAt",
        meta: { label: t("date") },
        accessorKey: "placedAt",
        header: ({ column }) => <DataTableColumnHeader column={column} title={t("date")} />,
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">{format.date(row.original.placedAt)}</span>
        ),
      },
      {
        id: "actions",
        meta: { label: common("actions") },
        header: () => <span className="sr-only">{common("actions")}</span>,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const order = row.original
          const next = forwardStatus(order.allowedTransitions)
          const busy = updating === order.id
          return (
            <div className="flex items-center justify-end gap-1">
              {next ? (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void advance(order)}>
                  {busy ? <Spinner /> : <CheckIcon aria-hidden="true" />}
                  {t("markAs", { status: statusLabel(next) })}
                </Button>
              ) : null}
              <Link
                to="/orders/$orderId"
                params={{ orderId: order.id }}
                aria-label={t("open", { number: order.orderNumber })}
                className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
              >
                <ChevronRightIcon aria-hidden="true" className="cn-rtl-flip" />
              </Link>
            </div>
          )
        },
      },
    ],
    [t, common, statusLabel, format, updating],
  )

  const tableApi = useDataTable({
    columns,
    rows: data.orders,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.id,
    onQueryChange: (next) => void navigate({ search: listSearch.toSearch(next) }),
  })

  return (
    <ListPage
      header={
        <PageHeader
          title={t("title")}
          description={t("description", { count: data.all })}
          actions={
            <>
              <RefreshButton />
              {canWrite ? (
                <Link to="/orders/new" className={buttonVariants({ variant: "default" })}>
                  <PlusIcon aria-hidden="true" />
                  {t("create")}
                </Link>
              ) : null}
            </>
          }
        />
      }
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
                label: common("status"),
                multiple: true,
                options: orderStatuses.map((value) => ({
                  value,
                  label: statusLabel(value),
                  count: data.facets.status[value] ?? 0,
                })),
              },
              {
                id: "payment",
                label: t("payment"),
                multiple: true,
                options: (["pending", "paid", "failed", "refunded"] as const).map((value) => ({
                  value,
                  label: paymentLabel(value),
                  count: data.facets.payment[value] ?? 0,
                })),
              },
              {
                id: "awaitingPayment",
                label: t("verification"),
                multiple: false,
                options: [{ value: "1", label: t("awaiting"), count: data.facets.awaitingPayment["1"] ?? 0 }],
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
                <ClipboardListIcon aria-hidden="true" />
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
