import { useTranslations } from "@bagdad/i18n"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@bagdad/ui/elements/chart"
import { cn } from "@bagdad/ui/lib/cn"
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Area, AreaChart, Bar, BarChart, XAxis, YAxis } from "recharts"

import { useFormat } from "../../lib/format"

export interface Stats {
  days: number
  orders: { total: number; previous: number; series: { date: string; value: number }[] }
  revenue: { total: number; previous: number; series: { date: string; value: number }[] }
  averageOrder: { value: number; previous: number; series: { date: string; value: number }[] }
  catalog: { published: number; hidden: number }
  stock: { inStock: number; low: number; out: number }
  topProducts: { name: string; units: number }[]
}

/** Percent change against the period before; null when there was nothing before to compare with. */
function change(current: number, previous: number): number | null {
  if (previous === 0) return null
  return ((current - previous) / previous) * 100
}

function Delta({ current, previous }: { current: number; previous: number }) {
  const t = useTranslations("admin.storefrontPage.kpi")
  const format = useFormat()
  const pct = change(current, previous)
  if (pct === null) return <span className="text-xs text-muted-foreground">{current > 0 ? t("new") : t("noChange")}</span>
  const rounded = Math.round(pct)
  if (rounded === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <MinusIcon className="size-3" aria-hidden="true" />
        {t("noChange")}
      </span>
    )
  }
  const up = rounded > 0
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", up ? "text-success" : "text-destructive")}>
      {up ? <ArrowUpRightIcon className="size-3" aria-hidden="true" /> : <ArrowDownRightIcon className="size-3" aria-hidden="true" />}
      {t(up ? "up" : "down", { value: format.percent(Math.abs(rounded)) })}
    </span>
  )
}

function Kpi({ label, value, note, children, delta }: { label: string; value: ReactNode; note?: ReactNode; children?: ReactNode; delta?: ReactNode }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
        {delta ? <div>{delta}</div> : null}
      </CardHeader>
      <CardContent className="mt-auto flex flex-col gap-2">
        {children}
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </CardContent>
    </Card>
  )
}

function Spark({ data, id, label, money }: { data: { date: string; value: number }[]; id: string; label: string; money: boolean }) {
  const format = useFormat()
  const config = { value: { label, color: "var(--color-chart-1)" } } satisfies ChartConfig
  return (
    <ChartContainer config={config} className="aspect-auto h-16 w-full" role="img" aria-label={label}>
      <AreaChart data={data} margin={{ left: 0, right: 0, top: 4, bottom: 0 }}>
        <defs>
          <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-value)" stopOpacity={0.35} />
            <stop offset="95%" stopColor="var(--color-value)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="date" hide />
        <YAxis hide domain={[0, "dataMax"]} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              hideIndicator
              labelFormatter={(_, payload) => {
                const date = payload?.[0]?.payload?.date
                return typeof date === "string" ? format.date(date) : ""
              }}
              formatter={(value) => <span className="font-medium tabular-nums">{money ? format.money(Number(value)) : format.number(Number(value))}</span>}
            />
          }
        />
        <Area dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} fill={`url(#spark-${id})`} dot={false} />
      </AreaChart>
    </ChartContainer>
  )
}

/** A single stacked bar with a legend: each part has its own colour, a count and a text label (not colour alone). */
function Stack({ parts, label }: { parts: { key: string; label: string; value: number; color: string }[]; label: string }) {
  const format = useFormat()
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <div className="grid gap-2">
      <div role="img" aria-label={label} className="flex h-3 overflow-hidden rounded-full bg-muted">
        {total > 0
          ? parts
              .filter((part) => part.value > 0)
              .map((part) => <div key={part.key} className="h-full first:rounded-s-full last:rounded-e-full" style={{ width: `${(part.value / total) * 100}%`, background: part.color }} />)
          : null}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: part.color }} aria-hidden="true" />
            <span className="text-muted-foreground">{part.label}</span>
            <span className="font-medium tabular-nums">{format.number(part.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StorefrontKpis({ stats }: { stats: Stats }) {
  const t = useTranslations("admin.storefrontPage.kpi")
  const format = useFormat()
  const topConfig = { units: { label: t("topNote"), color: "var(--color-chart-2)" } } satisfies ChartConfig
  const publishedTotal = stats.catalog.published + stats.catalog.hidden
  return (
    <section aria-labelledby="sf-kpis" className="grid gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="sf-kpis" className="text-base font-semibold">
          {t("heading")}
        </h2>
        <span className="text-sm text-muted-foreground">{t("period")}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi label={t("orders")} value={format.number(stats.orders.total)} delta={<Delta current={stats.orders.total} previous={stats.orders.previous} />} note={t("ordersNote", { previous: format.number(stats.orders.previous) })}>
          <Spark data={stats.orders.series} id="orders" label={t("orders")} money={false} />
        </Kpi>
        <Kpi label={t("revenue")} value={format.money(stats.revenue.total)} delta={<Delta current={stats.revenue.total} previous={stats.revenue.previous} />} note={t("revenueNote", { previous: format.money(stats.revenue.previous) })}>
          <Spark data={stats.revenue.series} id="revenue" label={t("revenue")} money />
        </Kpi>
        <Kpi label={t("average")} value={format.money(stats.averageOrder.value)} delta={<Delta current={stats.averageOrder.value} previous={stats.averageOrder.previous} />} note={t("averageNote", { previous: format.money(stats.averageOrder.previous) })}>
          <Spark data={stats.averageOrder.series} id="average" label={t("average")} money />
        </Kpi>
        <Kpi label={t("products")} value={format.number(publishedTotal)} note={t("productsNote", { published: format.number(stats.catalog.published), hidden: format.number(stats.catalog.hidden) })}>
          <Stack
            label={t("products")}
            parts={[
              { key: "published", label: t("published"), value: stats.catalog.published, color: "var(--color-chart-1)" },
              { key: "hidden", label: t("hidden"), value: stats.catalog.hidden, color: "var(--color-chart-4)" },
            ]}
          />
        </Kpi>
        <Kpi label={t("stock")} value={format.number(stats.stock.inStock + stats.stock.low + stats.stock.out)} note={t("stockNote", { low: format.number(stats.stock.low), out: format.number(stats.stock.out) })}>
          <Stack
            label={t("stock")}
            parts={[
              { key: "in", label: t("inStock"), value: stats.stock.inStock, color: "var(--color-chart-1)" },
              { key: "low", label: t("low"), value: stats.stock.low, color: "var(--color-chart-3)" },
              { key: "out", label: t("out"), value: stats.stock.out, color: "var(--color-chart-5)" },
            ]}
          />
        </Kpi>
        <Kpi label={t("top")} value={stats.topProducts[0] ? t("units", { count: format.number(stats.topProducts[0].units) }) : format.number(0)} note={stats.topProducts.length === 0 ? t("noTop") : t("topNote")}>
          {stats.topProducts.length > 0 ? (
            <ChartContainer config={topConfig} className="aspect-auto h-28 w-full" role="img" aria-label={t("top")}>
              <BarChart data={stats.topProducts} layout="vertical" margin={{ left: 0, right: 8, top: 0, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={96} interval={0} tick={{ fontSize: 11 }} tickFormatter={(value: string) => (value.length > 14 ? `${value.slice(0, 13)}…` : value)} />
                <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                <Bar dataKey="units" fill="var(--color-units)" radius={3} barSize={10} />
              </BarChart>
            </ChartContainer>
          ) : null}
        </Kpi>
      </div>
    </section>
  )
}
