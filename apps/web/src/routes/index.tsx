import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { buttonVariants } from "@sosthirbazar/ui/elements/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@sosthirbazar/ui/elements/chart"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@sosthirbazar/ui/elements/empty"
import { DashboardPage, DashboardPageSkeleton, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  ArrowRightIcon,
  BarChart3Icon,
  BoxIcon,
  ClipboardListIcon,
  ExternalLinkIcon,
  HourglassIcon,
  GlobeIcon,
  MegaphoneIcon,
  PercentIcon,
  TruckIcon,
} from "lucide-react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { LoadError, OrderStatusBadge, RefreshButton, StatCard } from "../components/shared"
import { api } from "../lib/api"
import { useFormat, useLang } from "../lib/format"

interface Analytics {
  kpis: {
    totalRevenue: number
    todayRevenue: number
    totalOrders: number
    pendingOrders: number
    avgOrderValue: number
    totalProducts: number
    lowStockCount: number
    outOfStockCount: number
    activeDiscounts: number
    publishedStorefrontCount: number
  }
  revenueTrend: { date: string; label: string; revenue: number; orders: number }[]
  statusBreakdown: { status: string; count: number }[]
  categoryBreakdown: { name: string; productCount: number; stockValue: number }[]
}

interface AwaitingOrder {
  id: string
  orderNumber: string
  customerName: string
  totalAmount: number
  awaitingPayment: { methodNameBn: string | null; methodNameEn: string | null; transactionId: string | null; amount: number; createdAt: string } | null
}

const storefrontUrl = import.meta.env.VITE_STOREFRONT_URL ?? "http://localhost:3001"

export const Route = createFileRoute("/")({
  loader: async () => {
    const [analytics, awaiting, online] = await Promise.all([
      api.get<Analytics>("/admin/analytics"),
      api.get<{ orders: AwaitingOrder[]; total: number }>("/admin/orders?awaitingPayment=1&sort=placedAt.asc&pageSize=10"),
      api.get("/health").then(
        () => true,
        () => false,
      ),
    ])
    return { analytics, awaiting, online }
  },
  pendingComponent: DashboardPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: Dashboard,
})

function Dashboard() {
  const t = useTranslations("admin.dashboard")
  const nav = useTranslations("admin.nav")
  const common = useTranslations("admin.common")
  const format = useFormat()
  const { analytics, awaiting, online } = Route.useLoaderData()
  const lang = useLang()
  const { kpis } = analytics
  /** How long ago, in the largest whole unit. */
  const age = (iso: string) => {
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
    if (minutes < 60) return t("ageMinutes", { count: minutes })
    if (minutes < 60 * 24) return t("ageHours", { count: Math.floor(minutes / 60) })
    return t("ageDays", { count: Math.floor(minutes / (60 * 24)) })
  }
  const stockWarning = kpis.lowStockCount > 0 || kpis.outOfStockCount > 0

  const trendConfig = { revenue: { label: t("trendLabel"), color: "var(--color-chart-1)" } } satisfies ChartConfig
  const categoryConfig = {
    stockValue: { label: t("categoryLabel"), color: "var(--color-chart-2)" },
  } satisfies ChartConfig
  const hasTrend = analytics.revenueTrend.some((point) => point.revenue > 0)

  const shortcuts = [
    { label: nav("products"), href: "/products", icon: BoxIcon },
    { label: nav("discounts"), href: "/discounts", icon: PercentIcon },
    { label: nav("storefront"), href: "/online-store", icon: GlobeIcon },
    { label: nav("tracking"), href: "/settings/tracking", icon: MegaphoneIcon },
    { label: nav("orders"), href: "/orders", icon: ClipboardListIcon },
    { label: nav("deliveryZones"), href: "/settings/delivery-zones", icon: TruckIcon },
  ]

  return (
    <DashboardPage
      header={
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {t("title")}
              <Badge variant={online ? "secondary" : "destructive"}>
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${online ? "bg-success" : "bg-destructive"}`}
                />
                {online ? t("apiOnline") : t("apiOffline")}
              </Badge>
            </span>
          }
          description={t("description")}
          actions={
            <>
              <RefreshButton />
              <a
                href={storefrontUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "default" })}
              >
                <ExternalLinkIcon aria-hidden="true" />
                {common("openStorefront")}
              </a>
            </>
          }
        />
      }
      stats={
        <>
          <StatCard
            label={t("revenue")}
            value={format.money(kpis.totalRevenue)}
            note={t("revenueToday", { amount: format.money(kpis.todayRevenue) })}
            icon={BarChart3Icon}
            href="/reports"
          />
          <StatCard
            label={t("orders")}
            value={format.number(kpis.totalOrders)}
            note={t("ordersPending", { count: kpis.pendingOrders })}
            icon={ClipboardListIcon}
            href="/orders"
          />
          <StatCard
            label={t("inventory")}
            value={format.number(kpis.totalProducts)}
            note={t("stockAlerts", { low: kpis.lowStockCount, out: kpis.outOfStockCount })}
            tone={stockWarning ? "warning" : "default"}
            icon={BoxIcon}
            href="/products"
          />
          <StatCard
            label={t("discounts")}
            value={format.number(kpis.activeDiscounts)}
            note={t("published", { count: kpis.publishedStorefrontCount })}
            icon={PercentIcon}
            href="/discounts"
          />
        </>
      }
      chart={
        <Card className="h-full">
          <CardHeader>
            <CardTitle>{t("trendTitle")}</CardTitle>
            <CardDescription>{t("trendDescription", { amount: format.money(kpis.avgOrderValue) })}</CardDescription>
            <CardAction>
              <Link to="/reports" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {t("viewReports")}
                <ArrowRightIcon aria-hidden="true" className="cn-rtl-flip" />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {hasTrend ? (
              <ChartContainer config={trendConfig} className="aspect-auto h-64 w-full">
                <AreaChart data={analytics.revenueTrend} margin={{ left: 4, right: 12, top: 8 }}>
                  <defs>
                    <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-revenue)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--color-revenue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={24}
                    tickFormatter={(value: string) => format.date(value).replace(/,?\s*\S+$/, "")}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    tickFormatter={(value: number) => format.compact(value)}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        labelFormatter={(_, payload) => {
                          const date = payload?.[0]?.payload?.date
                          return typeof date === "string" ? format.date(date) : ""
                        }}
                      />
                    }
                  />
                  <Area
                    dataKey="revenue"
                    type="monotone"
                    stroke="var(--color-revenue)"
                    strokeWidth={2}
                    fill="url(#revenue-fill)"
                  />
                </AreaChart>
              </ChartContainer>
            ) : (
              <ChartEmpty text={t("noData")} />
            )}
          </CardContent>
        </Card>
      }
      side={
        <Card className="h-full">
          <CardHeader>
            <CardTitle>{t("categoryTitle")}</CardTitle>
            <CardDescription>{t("categoryDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.categoryBreakdown.length > 0 ? (
              <ChartContainer config={categoryConfig} className="aspect-auto h-64 w-full">
                <BarChart data={analytics.categoryBreakdown} layout="vertical" margin={{ left: 0, right: 12 }}>
                  <CartesianGrid horizontal={false} />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value: number) => format.compact(value)}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    tickLine={false}
                    axisLine={false}
                    width={112}
                    interval={0}
                  />
                  <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                  <Bar dataKey="stockValue" fill="var(--color-stockValue)" radius={4} />
                </BarChart>
              </ChartContainer>
            ) : (
              <ChartEmpty text={t("noData")} />
            )}
          </CardContent>
        </Card>
      }
      recent={
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>{t("awaitingTitle")}</CardTitle>
              <CardDescription>
                {t("awaitingDescription")}
                {awaiting.total > 0 ? ` ${t("awaitingCount", { count: awaiting.total })}` : ""}
              </CardDescription>
              {awaiting.total > 0 ? (
                <CardAction>
                  <Link to="/orders" search={{ filters: { awaitingPayment: ["1"] } }} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    {t("awaitingViewAll")}
                    <ArrowRightIcon aria-hidden="true" className="cn-rtl-flip" />
                  </Link>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              {awaiting.orders.length > 0 ? (
                <ul className="grid gap-2">
                  {awaiting.orders.map((order) => {
                    const payment = order.awaitingPayment
                    return (
                      <li key={order.id}>
                        <Link
                          to="/orders/$orderId"
                          params={{ orderId: order.id }}
                          aria-label={t("awaitingOpen", { number: order.orderNumber })}
                          className="grid items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted sm:grid-cols-[11rem_1fr_auto_auto]"
                        >
                          <span className="font-medium tabular-nums">{order.orderNumber}</span>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate">{order.customerName}</span>
                            {payment ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {(lang === "bn" ? payment.methodNameBn : payment.methodNameEn) ?? ""} · <span className="font-mono">{payment.transactionId}</span>
                              </span>
                            ) : null}
                          </span>
                          <span className="font-medium tabular-nums">{format.money(payment?.amount ?? order.totalAmount)}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{payment ? age(payment.createdAt) : ""}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <HourglassIcon aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>{t("awaitingEmpty")}</EmptyTitle>
                    <EmptyDescription>{t("awaitingEmptyDescription")}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("statusTitle")}</CardTitle>
              <CardDescription>{t("statusDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              {analytics.statusBreakdown.length > 0 ? (
                <ul className="grid gap-2">
                  {analytics.statusBreakdown.map((item) => (
                    <li key={item.status}>
                      <Link
                        to="/orders"
                        search={{ filters: { status: [item.status] } }}
                        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted"
                      >
                        <OrderStatusBadge status={item.status} />
                        <span className="font-medium tabular-nums">{format.number(item.count)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyTitle>{t("noOrders")}</EmptyTitle>
                    <EmptyDescription>{t("noOrdersDescription")}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("shortcutsTitle")}</CardTitle>
              <CardDescription>{t("shortcutsDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-2 sm:grid-cols-2">
                {shortcuts.map((item) => (
                  <li key={item.href}>
                    <Link
                      to={item.href}
                      className="flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      <item.icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      }
    />
  )
}

function ChartEmpty({ text }: { text: string }) {
  return <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">{text}</p>
}
