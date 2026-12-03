import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button, buttonVariants } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@sosthirbazar/ui/elements/table"
import { DetailsPage, DetailsPageSkeleton, NotFoundState, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { confirm, toast } from "@sosthirbazar/ui/overlays"
import { usePermission } from "@sosthirbazar/ui/permissions"
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"

import { routerLink } from "../components/router-link"
import { LoadError, OrderStatusBadge, PaymentStatusBadge } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat } from "../lib/format"

interface CustomerDetail {
  customer: { id: string; name: string; phone: string; email: string | null; status: "active" | "blocked"; createdAt: string }
  addresses: { id: string; label: string; addressLine1: string; addressLine2: string | null; isDefault: boolean; zoneName: string; city: string }[]
  stats: { orderCount: number; totalSpend: number; lastOrderAt: string | null }
  account: { hasAccount: boolean; createdAt: string | null }
}

interface HistoryRow {
  id: string
  orderNumber: string
  channel: string
  orderStatus: string
  paymentStatus: string
  totalAmount: number
  placedAt: string
  itemCount: number
}

const pageSize = 10

export const Route = createFileRoute("/customers/$customerId")({
  loader: async ({ params }) => {
    try {
      return await api.get<CustomerDetail>(`/admin/customers/${params.customerId}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  pendingComponent: DetailsPageSkeleton,
  notFoundComponent: CustomerNotFound,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: CustomerPage,
})

function CustomerNotFound() {
  const t = useTranslations("admin.customers")
  return (
    <PageContainer>
      <PageHeader title={t("notFound")} back={{ href: "/customers", label: t("back") }} renderLink={routerLink} />
      <NotFoundState headingLevel={2} title={t("notFound")} description={t("notFoundDescription")} />
    </PageContainer>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end font-medium tabular-nums">{children}</dd>
    </div>
  )
}

function CustomerPage() {
  const t = useTranslations("admin.customers")
  const channel = useTranslations("admin.channel")
  const orderT = useTranslations("admin.orders")
  const format = useFormat()
  const errorText = useApiErrorText()
  const { customer, addresses, stats, account } = Route.useLoaderData()
  const router = useRouter()
  const canWrite = usePermission("order.write")
  const [page, setPage] = useState(1)
  const [history, setHistory] = useState<{ orders: HistoryRow[]; total: number } | null>(null)
  const pages = Math.max(1, Math.ceil((history?.total ?? stats.orderCount) / pageSize))

  useEffect(() => {
    let live = true
    api
      .get<{ orders: HistoryRow[]; total: number }>(`/admin/customers/${customer.id}/orders?page=${page}&pageSize=${pageSize}`)
      .then((result) => live && setHistory(result))
      .catch(() => live && setHistory({ orders: [], total: 0 }))
    return () => {
      live = false
    }
  }, [customer.id, page, stats.orderCount])

  const blocked = customer.status === "blocked"
  async function toggleBlock() {
    const next = blocked ? "active" : "blocked"
    const done = await confirm({
      title: blocked ? t("unblockTitle", { name: customer.name }) : t("blockTitle", { name: customer.name }),
      description: blocked ? t("unblockDescription") : t("blockDescription"),
      confirmLabel: blocked ? t("unblock") : t("block"),
      destructive: !blocked,
      action: async () => {
        try {
          await api.patch(`/admin/customers/${customer.id}`, { status: next })
          await router.invalidate()
        } catch (error) {
          toast.error(errorText(error))
          throw error
        }
      },
    })
    if (done) toast.success(blocked ? t("unblockedDone", { name: customer.name }) : t("blockedDone", { name: customer.name }))
  }

  return (
    <DetailsPage
      header={
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {customer.name}
              <Badge variant={blocked ? "destructive" : "secondary"}>{t(customer.status)}</Badge>
            </span>
          }
          description={customer.phone}
          back={{ href: "/customers", label: t("back") }}
          renderLink={routerLink}
          actions={
            canWrite ? (
              <>
                <Link to="/orders/new" search={{ customer: customer.id }} className={buttonVariants({ variant: "outline" })}>
                  <PlusIcon aria-hidden="true" />
                  {t("newOrder")}
                </Link>
                <Button variant={blocked ? "default" : "destructive"} onClick={() => void toggleBlock()}>
                  {blocked ? t("unblock") : t("block")}
                </Button>
              </>
            ) : null
          }
        />
      }
      aside={
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("contact")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <Row label={t("phone")}>
                  <a href={`tel:${customer.phone}`} className="hover:underline">
                    {customer.phone}
                  </a>
                </Row>
                {customer.email ? <Row label={t("email")}>{customer.email}</Row> : null}
                <Row label={t("since")}>{format.date(customer.createdAt)}</Row>
                <Row label={t("account")}>
                  <Badge variant={account.hasAccount ? "secondary" : "outline"}>{account.hasAccount ? t("accountYes") : t("accountNo")}</Badge>
                </Row>
                {account.createdAt ? <Row label={t("accountSince")}>{format.date(account.createdAt)}</Row> : null}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("addresses")}</CardTitle>
            </CardHeader>
            <CardContent>
              {addresses.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noAddresses")}</p>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {addresses.map((address) => (
                    <li key={address.id} className="rounded-md bg-muted px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{address.zoneName}</span>
                        {address.isDefault ? <Badge variant="outline">{t("defaultAddress")}</Badge> : null}
                      </div>
                      <p className="text-muted-foreground">{[address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(", ")}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      }
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("stats")}</CardTitle>
          <CardDescription>{t("spendNote")}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">{t("orders")}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{format.number(stats.orderCount)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("spend")}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{format.money(stats.totalSpend)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("lastOrder")}</dt>
              <dd className="text-2xl font-semibold">{stats.lastOrderAt ? format.date(stats.lastOrderAt) : t("never")}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("history")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {history && history.orders.length === 0 ? (
            <p className="px-6 text-sm text-muted-foreground">{t("noHistory")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="ps-6">{orderT("number")}</TableHead>
                  <TableHead>{orderT("date")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead>{orderT("payment")}</TableHead>
                  <TableHead className="pe-6 text-end">{orderT("amount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(history?.orders ?? []).map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="ps-6">
                      <Link to="/orders/$orderId" params={{ orderId: order.id }} className="font-medium tabular-nums hover:underline">
                        {order.orderNumber}
                      </Link>
                      <div className="text-xs text-muted-foreground">{order.channel === "storefront" || order.channel === "pos" || order.channel === "phone" ? channel(order.channel) : order.channel}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{format.date(order.placedAt)}</TableCell>
                    <TableCell>
                      <OrderStatusBadge status={order.orderStatus} />
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </TableCell>
                    <TableCell className="pe-6 text-end font-medium tabular-nums">{format.money(order.totalAmount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {pages > 1 ? (
            <div className="flex items-center justify-between gap-2 px-6 pt-4 text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t("previous")}
              </Button>
              <span className="text-muted-foreground tabular-nums">{t("page", { page, pages })}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                {t("next")}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </DetailsPage>
  )
}
