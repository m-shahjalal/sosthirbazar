import { useTranslations } from "@bagdad/i18n"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { Field, FieldLabel } from "@bagdad/ui/elements/field"
import { DatePicker } from "@bagdad/ui/elements/date-picker"
import { fromIsoDate, toIsoDate } from "@bagdad/ui/form"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@bagdad/ui/elements/chart"
import { DashboardPageSkeleton, PageContainer, PageGrid, PageHeader } from "@bagdad/ui/layout"
import { cn } from "@bagdad/ui/lib/cn"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { BarChart3Icon, ClipboardListIcon, ReceiptIcon, WalletIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, XAxis, YAxis } from "recharts"

import { isOrderStatus, LoadError, RefreshButton, StatCard } from "../components/shared"
import { api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat } from "../lib/format"

const periods = [7, 30, 90] as const
type Period = (typeof periods)[number]

interface Analytics {
  kpis: { todayRevenue: number }
  revenueTrend: { date: string; revenue: number; orders: number }[]
  statusBreakdown: { status: string; count: number }[]
  categoryBreakdown: { name: string; productCount: number; stockValue: number }[]
}

export const Route = createFileRoute("/reports")({
  staticData: { crumbs: [{ section: "sales", label: "admin.nav.reports" }] },
  validateSearch: (input: Record<string, unknown>): { period?: Period } => {
    const value = Number(input.period)
    return periods.includes(value as Period) && value !== 30 ? { period: value as Period } : {}
  },
  loaderDeps: ({ search }) => ({ period: search.period ?? 30 }),
  loader: ({ deps }) => api.get<Analytics>(`/admin/analytics?period=${deps.period}`),
  pendingComponent: DashboardPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: ReportsPage,
})

const pieColors = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)", "var(--color-chart-5)"]

function ReportsPage() {
  const t = useTranslations("admin.reports")
  const statusLabel = useTranslations("admin.orderStatus")
  const format = useFormat()
  const data = Route.useLoaderData()
  const period = Route.useSearch().period ?? 30

  const revenue = data.revenueTrend.reduce((sum, day) => sum + day.revenue, 0)
  const orders = data.revenueTrend.reduce((sum, day) => sum + day.orders, 0)
  const trendConfig = {
    revenue: { label: t("revenue"), color: "var(--color-chart-1)" },
    orders: { label: t("ordersLabel"), color: "var(--color-chart-2)" },
  } satisfies ChartConfig
  const statusData = data.statusBreakdown.map((item, index) => ({
    key: item.status,
    name: isOrderStatus(item.status) ? statusLabel(item.status) : item.status,
    count: item.count,
    fill: pieColors[index % pieColors.length] ?? "var(--color-chart-1)",
  }))
  const statusConfig = Object.fromEntries(statusData.map((item) => [item.key, { label: item.name }])) satisfies ChartConfig
  const categories = [...data.categoryBreakdown].sort((a, b) => b.productCount - a.productCount).slice(0, 8)
  const categoryConfig = { productCount: { label: t("productsLabel"), color: "var(--color-chart-3)" } } satisfies ChartConfig

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<RefreshButton />}
        tabs={
          <nav aria-label={t("period")} className="flex flex-wrap gap-2">
            {periods.map((days) => (
              <Link
                key={days}
                to="/reports"
                search={days === 30 ? {} : { period: days }}
                aria-current={period === days ? "page" : undefined}
                className={cn(buttonVariants({ variant: period === days ? "default" : "outline", size: "sm" }))}
              >
                {t("lastDays", { days: format.number(days) })}
              </Link>
            ))}
          </nav>
        }
      />
      <PageGrid columns={4}>
        <StatCard label={t("revenue")} value={format.money(revenue)} note={t("lastDays", { days: format.number(period) })} icon={WalletIcon} />
        <StatCard label={t("today")} value={format.money(data.kpis.todayRevenue)} icon={ReceiptIcon} />
        <StatCard label={t("orders")} value={format.number(orders)} note={t("lastDays", { days: format.number(period) })} icon={ClipboardListIcon} />
        <StatCard
          label={t("avgOrder")}
          value={format.money(orders > 0 ? Math.round(revenue / orders) : 0)}
          icon={BarChart3Icon}
        />
      </PageGrid>
      <Card>
        <CardHeader>
          <CardTitle>{t("trendTitle")}</CardTitle>
          <CardDescription>{t("trendDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={trendConfig} className="aspect-auto h-80 w-full">
            <ComposedChart data={data.revenueTrend} margin={{ left: 4, right: 4, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={28}
                tickFormatter={(value: string) => format.date(value).replace(/,?\s*\S+$/, "")}
              />
              <YAxis yAxisId="revenue" tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => format.compact(v)} />
              <YAxis yAxisId="orders" orientation="right" tickLine={false} axisLine={false} width={32} allowDecimals={false} tickFormatter={(v: number) => format.number(v)} />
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
              <ChartLegend content={<ChartLegendContent />} />
              <Bar yAxisId="revenue" dataKey="revenue" fill="var(--color-revenue)" radius={[4, 4, 0, 0]} />
              <Line yAxisId="orders" dataKey="orders" type="monotone" stroke="var(--color-orders)" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>
      <ProfitSection />
      <PageGrid columns={2}>
        <Card>
          <CardHeader>
            <CardTitle>{t("statusTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={statusConfig} className="aspect-auto h-72 w-full">
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
                <Pie data={statusData} dataKey="count" nameKey="key" innerRadius={56} strokeWidth={2}>
                  {statusData.map((item) => (
                    <Cell key={item.key} fill={item.fill} />
                  ))}
                </Pie>
                <ChartLegend content={<ChartLegendContent nameKey="key" />} />
              </PieChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("categoryTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={categoryConfig} className="aspect-auto h-72 w-full">
              <BarChart data={categories} layout="vertical" margin={{ left: 0, right: 12 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(v: number) => format.number(v)} />
                <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={112} interval={0} />
                <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                <Bar dataKey="productCount" fill="var(--color-productCount)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </PageGrid>
    </PageContainer>
  )
}

interface Profit {
  totals: { revenue: number; cost: number; profit: number; marginPercent: number; orders: number; unknownCostOrders: number }
  rows: { key: string; label: string; orders: number; revenue: number; cost: number; profit: number; marginPercent: number }[]
}

const groups = ["day", "product", "category"] as const
type Group = (typeof groups)[number]

/** Dhaka calendar date (UTC+6) `daysAgo` days back, as YYYY-MM-DD. */
const dhakaDay = (daysAgo = 0) => new Date(Date.now() + 6 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10)

function ProfitSection() {
  const t = useTranslations("admin.reports")
  const format = useFormat()
  const errorText = useApiErrorText()
  const [from, setFrom] = useState(() => dhakaDay(29))
  const [to, setTo] = useState(() => dhakaDay())
  const [group, setGroup] = useState<Group>("day")
  const [data, setData] = useState<Profit | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!from || !to) return
    let live = true
    setError(null)
    api
      .get<Profit>(`/admin/analytics/profit?from=${from}&to=${to}&groupBy=${group}`)
      .then((result) => live && setData(result))
      .catch((failure) => {
        if (live) {
          setData(null)
          setError(errorText(failure))
        }
      })
    return () => {
      live = false
    }
  }, [from, to, group, errorText])

  const groupLabel = { day: t("groupDay"), product: t("groupProduct"), category: t("groupCategory") } satisfies Record<Group, string>
  const rowHead = { day: t("rowDay"), product: t("rowProduct"), category: t("rowCategory") } satisfies Record<Group, string>

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profitTitle")}</CardTitle>
        <CardDescription>{t("profitDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <Field className="w-44">
            <FieldLabel htmlFor="profit-from">{t("from")}</FieldLabel>
            <DatePicker id="profit-from" value={fromIsoDate(from)} {...(to ? { max: fromIsoDate(to) as Date } : {})} onChange={(date) => date && setFrom(toIsoDate(date))} />
          </Field>
          <Field className="w-44">
            <FieldLabel htmlFor="profit-to">{t("to")}</FieldLabel>
            <DatePicker id="profit-to" value={fromIsoDate(to)} {...(from ? { min: fromIsoDate(from) as Date } : {})} onChange={(date) => date && setTo(toIsoDate(date))} />
          </Field>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("profitTitle")}>
            {groups.map((value) => (
              <Button key={value} type="button" size="sm" variant={group === value ? "default" : "outline"} aria-pressed={group === value} onClick={() => setGroup(value)}>
                {groupLabel[value]}
              </Button>
            ))}
          </div>
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        {data ? (
          <>
            <PageGrid columns={4}>
              <StatCard label={t("profitRevenue")} value={format.money(data.totals.revenue)} icon={WalletIcon} />
              <StatCard label={t("cost")} value={format.money(data.totals.cost)} icon={ReceiptIcon} />
              <StatCard label={t("profit")} value={format.money(data.totals.profit)} icon={BarChart3Icon} />
              <StatCard label={t("margin")} value={format.percent(data.totals.marginPercent)} note={`${t("orders")}: ${format.number(data.totals.orders)}`} icon={ClipboardListIcon} />
            </PageGrid>
            {data.totals.unknownCostOrders > 0 ? <p className="text-sm text-muted-foreground">{t("unknownCost", { count: data.totals.unknownCostOrders })}</p> : null}
            {data.rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noRows")}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{rowHead[group]}</TableHead>
                    <TableHead className="text-end">{t("rowOrders")}</TableHead>
                    <TableHead className="text-end">{t("profitRevenue")}</TableHead>
                    <TableHead className="text-end">{t("cost")}</TableHead>
                    <TableHead className="text-end">{t("profit")}</TableHead>
                    <TableHead className="text-end">{t("margin")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row) => (
                    <TableRow key={row.key}>
                      <TableCell className="font-medium">{group === "day" ? format.date(row.label) : row.label}</TableCell>
                      <TableCell className="text-end tabular-nums">{format.number(row.orders)}</TableCell>
                      <TableCell className="text-end tabular-nums">{format.money(row.revenue)}</TableCell>
                      <TableCell className="text-end tabular-nums">{format.money(row.cost)}</TableCell>
                      <TableCell className="text-end font-medium tabular-nums">{format.money(row.profit)}</TableCell>
                      <TableCell className="text-end tabular-nums">{format.percent(row.marginPercent)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
