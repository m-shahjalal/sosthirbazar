import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@bagdad/ui/elements/chart"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@bagdad/ui/elements/dialog"
import { Progress } from "@bagdad/ui/elements/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bagdad/ui/elements/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { cn } from "@bagdad/ui/lib/cn"
import { Link } from "@tanstack/react-router"
import {
  AlertTriangleIcon,
  ArrowDownRightIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  GlobeIcon,
  MinusIcon,
} from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { useFormat } from "../../lib/format"

export type OverviewPeriod = 7 | 30 | 90
export type TrafficSourceKey = "direct" | "social" | "search" | "referral"
export type HealthKey =
  | "storePublished"
  | "profileComplete"
  | "productsPublished"
  | "bannerImage"
  | "navigationConfigured"
  | "seoConfigured"
  | "deliveryAndPayment"
export type ActivityType =
  | "product_published"
  | "banner_updated"
  | "collection_updated"
  | "profile_updated"
  | "seo_updated"
  | "order_placed"

export interface OverviewSeriesPoint {
  date: string
  value: number
  previousValue: number
}

export interface StorefrontOverviewData {
  days: number
  profile: {
    storeName: string
    status: "published" | "draft"
    visibility: "public"
    lastUpdated: string | null
    completion: number
    integrations: {
      metaPixel: boolean
      metaCapi: boolean
      ga4: boolean
      gtm: boolean
      tiktok: boolean
    }
  }
  performance: {
    visitors: { total: number; previous: number; series: OverviewSeriesPoint[] }
    pageViews: { total: number; previous: number; series: OverviewSeriesPoint[] }
    conversionRate: { value: number; previous: number }
    addToCart: { total: number; previous: number; series: OverviewSeriesPoint[] }
    orders: { total: number; previous: number; series: OverviewSeriesPoint[] }
    revenue: { total: number; previous: number; series: OverviewSeriesPoint[] }
    averageOrder: { value: number; previous: number }
  }
  trafficSources: { source: TrafficSourceKey; visitors: number; percentage: number }[]
  funnel: { sessions: number; productView: number; addToCart: number; beginCheckout: number; orders: number }
  engagement: {
    avgSessionSeconds: { value: number; previous: number }
    bounceRate: { value: number; previous: number }
    productViews: { total: number; previous: number }
  }
  topProducts: { id: string; productId: string; name: string; views: number; addToCart: number; units: number }[]
  catalog: { published: number; hidden: number }
  stock: { inStock: number; low: number; out: number }
  health: { key: HealthKey; ok: boolean; href: string }[]
  activities: { id: string; type: ActivityType; title: string; detail: string | null; timestamp: string; href: string }[]
}

type TrafficMetric = "visitors" | "pageViews" | "addToCart" | "orders" | "revenue"
type Granularity = "daily" | "weekly"

function percentDelta(current: number, previous: number, isPointDiff = false): number | null {
  if (isPointDiff) return Math.round((current - previous) * 10) / 10
  if (previous === 0) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

function Delta({
  current,
  previous,
  invert = false,
  pointDiff = false,
  vsLabel,
}: {
  current: number
  previous: number
  invert?: boolean
  pointDiff?: boolean
  vsLabel: string
}) {
  const kpiT = useTranslations("admin.storefrontPage.kpi")
  const format = useFormat()
  const diff = percentDelta(current, previous, pointDiff)

  if (diff === null) {
    return (
      <span className="text-xs text-muted-foreground">
        {current > 0 ? kpiT("new") : kpiT("noChange")} · {vsLabel}
      </span>
    )
  }
  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <MinusIcon className="size-3" aria-hidden="true" />
        {kpiT("noChange")}
      </span>
    )
  }
  const up = diff > 0
  const good = invert ? !up : up
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className={cn("inline-flex items-center gap-0.5 font-medium tabular-nums", good ? "text-success" : "text-destructive")}>
        {up ? <ArrowUpRightIcon className="size-3.5" aria-hidden="true" /> : <ArrowDownRightIcon className="size-3.5" aria-hidden="true" />}
        {format.percent(Math.abs(diff))}
      </span>
      <span className="text-muted-foreground">{vsLabel}</span>
    </div>
  )
}

function OverviewKpiCard({ label, value, delta }: { label: string; value: ReactNode; delta: ReactNode }) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardDescription className="text-xs font-medium tracking-wide uppercase">{label}</CardDescription>
        <CardTitle className="text-2xl font-bold tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent className="mt-auto">{delta}</CardContent>
    </Card>
  )
}

function aggregateWeekly(series: OverviewSeriesPoint[]): OverviewSeriesPoint[] {
  const buckets: OverviewSeriesPoint[] = []
  for (let i = 0; i < series.length; i += 7) {
    const chunk = series.slice(i, i + 7)
    if (chunk.length === 0) continue
    buckets.push({
      date: chunk[0]!.date,
      value: chunk.reduce((sum, p) => sum + p.value, 0),
      previousValue: chunk.reduce((sum, p) => sum + p.previousValue, 0),
    })
  }
  return buckets
}

const sourceColors: Record<TrafficSourceKey, string> = {
  direct: "var(--color-chart-1)",
  social: "var(--color-chart-2)",
  search: "var(--color-chart-3)",
  referral: "var(--color-chart-4)",
}

export function StoreProfileCard({
  profile,
  storefrontUrl,
}: {
  profile: StorefrontOverviewData["profile"]
  storefrontUrl: string
}) {
  const t = useTranslations("admin.storefrontPage.overview.profile")
  const format = useFormat()
  const host = useMemo(() => {
    try {
      return new URL(storefrontUrl).host
    } catch {
      return storefrontUrl
    }
  }, [storefrontUrl])
  const published = profile.status === "published"

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardDescription className="text-xs font-semibold tracking-wide uppercase">{t("heading")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white p-1.5 shadow-2xs">
              <img src="/logo-icon.png" alt={profile.storeName} className="size-full object-contain" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="truncate text-lg font-semibold leading-tight">{profile.storeName}</h2>
              <a
                href={storefrontUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="block truncate text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                {host}
              </a>
            </div>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={published ? "secondary" : "outline"} className="gap-1.5">
                <span aria-hidden="true" className={cn("size-2 rounded-full", published ? "bg-success" : "bg-muted-foreground")} />
                {published ? t("published") : t("draft")}
              </Badge>
              <Badge variant="outline" className="gap-1.5">
                <GlobeIcon className="size-3 text-primary" aria-hidden="true" />
                {t("public")}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {profile.lastUpdated ? t("lastUpdated", { date: format.date(profile.lastUpdated) }) : t("neverUpdated")}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 max-w-md">
            <Progress value={profile.completion} className="gap-2" getAriaValueText={() => format.percent(profile.completion)}>
              <span className="text-sm font-medium">{t("completion")}</span>
              <span className="ml-auto text-sm font-semibold tabular-nums">{format.percent(profile.completion)}</span>
            </Progress>
          </div>
          <Link to="/settings/store" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}>
            {t("manage")}
            <ArrowRightIcon className="size-3.5 cn-rtl-flip" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">{t("trackingStatus")}:</span>
            {(["metaPixel", "metaCapi", "ga4", "gtm", "tiktok"] as const).filter((k) => profile.integrations[k]).length > 0 ? (
              (["metaPixel", "metaCapi", "ga4", "gtm", "tiktok"] as const)
                .filter((k) => profile.integrations[k])
                .map((k) => (
                  <Badge key={k} variant="secondary" className="gap-1.5 text-xs">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
                    {t(`providers.${k}`)}
                  </Badge>
                ))
            ) : (
              <span className="text-xs text-muted-foreground">{t("noTracking")}</span>
            )}
          </div>
          <Link to="/settings/tracking" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-fit")}>
            {t("configureTracking")}
            <ArrowRightIcon className="size-3.5 cn-rtl-flip" aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

export function StorePerformanceSection({
  data,
  period,
  onPeriodChange,
}: {
  data: StorefrontOverviewData
  period: OverviewPeriod
  onPeriodChange: (next: OverviewPeriod) => void
}) {
  const t = useTranslations("admin.storefrontPage.overview")
  const format = useFormat()
  const [compare, setCompare] = useState(false)
  const [metric, setMetric] = useState<TrafficMetric>("visitors")
  const [granularity, setGranularity] = useState<Granularity>("daily")

  const periodItems = [
    { value: "7", label: t("performance.last7Days") },
    { value: "30", label: t("performance.last30Days") },
    { value: "90", label: t("performance.last90Days") },
  ]
  const metricItems: { value: TrafficMetric; label: string }[] = [
    { value: "visitors", label: t("performance.visitors") },
    { value: "pageViews", label: t("performance.pageViews") },
    { value: "addToCart", label: t("performance.addToCart") },
    { value: "orders", label: t("performance.orders") },
    { value: "revenue", label: t("performance.revenue") },
  ]
  const granularityItems: { value: Granularity; label: string }[] = [
    { value: "daily", label: t("traffic.daily") },
    { value: "weekly", label: t("traffic.weekly") },
  ]

  const rawSeries = data.performance[metric].series
  const chartData = useMemo(() => (granularity === "weekly" ? aggregateWeekly(rawSeries) : rawSeries), [rawSeries, granularity])
  const hasTraffic = chartData.some((point) => point.value > 0 || (compare && point.previousValue > 0))
  const metricLabel = metricItems.find((m) => m.value === metric)?.label ?? t("performance.visitors")
  const isMoney = metric === "revenue"

  const chartConfig = {
    value: { label: metricLabel, color: "var(--color-chart-1)" },
    previousValue: { label: t("traffic.previousPeriod"), color: "var(--color-chart-3)" },
  } satisfies ChartConfig

  const vsLabel = t("performance.vsLastPeriod")

  return (
    <section aria-labelledby="sf-performance" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-2">
        <h2 id="sf-performance" className="text-sm font-semibold tracking-wide uppercase">
          {t("performance.heading")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            items={periodItems}
            value={String(period)}
            onValueChange={(value) => {
              const parsed = Number(value)
              if (parsed === 7 || parsed === 30 || parsed === 90) onPeriodChange(parsed)
            }}
          >
            <SelectTrigger size="sm" aria-label={t("performance.heading")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {periodItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant={compare ? "default" : "outline"}
            aria-pressed={compare}
            onClick={() => setCompare((prev) => !prev)}
          >
            {t("performance.compare")}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewKpiCard
          label={t("performance.visitors")}
          value={format.number(data.performance.visitors.total)}
          delta={<Delta current={data.performance.visitors.total} previous={data.performance.visitors.previous} vsLabel={vsLabel} />}
        />
        <OverviewKpiCard
          label={t("performance.pageViews")}
          value={format.number(data.performance.pageViews.total)}
          delta={<Delta current={data.performance.pageViews.total} previous={data.performance.pageViews.previous} vsLabel={vsLabel} />}
        />
        <OverviewKpiCard
          label={t("performance.conversionRate")}
          value={format.percent(data.performance.conversionRate.value)}
          delta={
            <Delta
              current={data.performance.conversionRate.value}
              previous={data.performance.conversionRate.previous}
              pointDiff
              vsLabel={vsLabel}
            />
          }
        />
        <OverviewKpiCard
          label={t("performance.addToCart")}
          value={format.number(data.performance.addToCart.total)}
          delta={<Delta current={data.performance.addToCart.total} previous={data.performance.addToCart.previous} vsLabel={vsLabel} />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-sm font-semibold tracking-wide uppercase">{t("traffic.heading")}</CardTitle>
            <CardAction className="flex flex-wrap items-center gap-2">
              <Select items={metricItems} value={metric} onValueChange={(v) => v && setMetric(v as TrafficMetric)}>
                <SelectTrigger size="sm" aria-label={t("traffic.heading")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {metricItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select items={granularityItems} value={granularity} onValueChange={(v) => v && setGranularity(v as Granularity)}>
                <SelectTrigger size="sm" aria-label={t("traffic.daily")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {granularityItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardAction>
          </CardHeader>
          <CardContent className="flex-1">
            {hasTraffic ? (
              <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
                <AreaChart data={chartData} margin={{ left: 4, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="traffic-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-value)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--color-value)" stopOpacity={0} />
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
                    width={48}
                    allowDecimals={false}
                    tickFormatter={(v: number) => (isMoney ? format.compact(v) : format.number(v))}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        labelFormatter={(_, payload) => {
                          const date = payload?.[0]?.payload?.date
                          return typeof date === "string" ? format.date(date) : ""
                        }}
                        formatter={(value, name) => (
                          <span className="font-medium tabular-nums">
                            {name === "previousValue" ? `${t("traffic.previousPeriod")}: ` : ""}
                            {isMoney ? format.money(Number(value)) : format.number(Number(value))}
                          </span>
                        )}
                      />
                    }
                  />
                  {compare ? <ChartLegend content={<ChartLegendContent />} /> : null}
                  {compare ? (
                    <Area
                      dataKey="previousValue"
                      type="monotone"
                      stroke="var(--color-previousValue)"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      fill="none"
                      dot={false}
                    />
                  ) : null}
                  <Area
                    dataKey="value"
                    type="monotone"
                    stroke="var(--color-value)"
                    strokeWidth={2}
                    fill="url(#traffic-fill)"
                    dot={false}
                  />
                </AreaChart>
              </ChartContainer>
            ) : (
              <div className="flex h-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                {t("traffic.noData")}
              </div>
            )}
          </CardContent>
          <CardFooter className="border-t pt-3">
            <Link to="/reports" search={period === 30 ? {} : { period }} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              {t("traffic.viewReport")}
              <ArrowRightIcon className="size-3.5 cn-rtl-flip" aria-hidden="true" />
            </Link>
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-sm font-semibold tracking-wide uppercase">{t("traffic.sourcesHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <ul className="grid gap-5">
              {data.trafficSources.map((item) => (
                <li key={item.source} className="grid gap-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{t(`traffic.sources.${item.source}`)}</span>
                    <span className="text-muted-foreground tabular-nums">
                      <span className="font-semibold text-foreground">{format.percent(item.percentage)}</span>
                      {item.visitors > 0 ? ` · ${t("traffic.visitorsCount", { count: format.number(item.visitors) })}` : ""}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={item.percentage} aria-valuemin={0} aria-valuemax={100}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${item.percentage}%`, backgroundColor: sourceColors[item.source] }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

function formatDuration(
  seconds: number,
  t: ReturnType<typeof useTranslations<"admin.storefrontPage.overview.engagement">>,
  format: ReturnType<typeof useFormat>,
): string {
  const whole = Math.max(0, Math.round(seconds))
  const mins = Math.floor(whole / 60)
  const secs = whole % 60
  if (mins === 0) return t("durationSec", { s: format.number(secs) })
  return t("durationMinSec", { m: format.number(mins), s: format.number(secs) })
}

/** Sessions that reached each step. Orders come from the orders table, the other steps from storefront events. */
function FunnelCard({ funnel }: { funnel: StorefrontOverviewData["funnel"] }) {
  const t = useTranslations("admin.storefrontPage.overview.funnel")
  const format = useFormat()
  const steps = [
    { key: "sessions", value: funnel.sessions },
    { key: "productView", value: funnel.productView },
    { key: "addToCart", value: funnel.addToCart },
    { key: "beginCheckout", value: funnel.beginCheckout },
    { key: "orders", value: funnel.orders },
  ] as const
  const top = Math.max(funnel.sessions, 1)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold tracking-wide uppercase">{t("heading")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-3">
          {steps.map((step) => {
            const share = Math.min(100, Math.round((step.value / top) * 1000) / 10)
            return (
              <li key={step.key} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span>{t(step.key)}</span>
                  <span className="tabular-nums">
                    <span className="font-medium">{format.number(step.value)}</span>
                    <span className="ms-2 text-xs text-muted-foreground">{format.percent(share)}</span>
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                </div>
              </li>
            )
          })}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">{t("note")}</p>
      </CardContent>
    </Card>
  )
}

export function CustomerEngagementSection({ data }: { data: StorefrontOverviewData }) {
  const t = useTranslations("admin.storefrontPage.overview")
  const tEngagement = useTranslations("admin.storefrontPage.overview.engagement")
  const format = useFormat()
  const vsLabel = t("performance.vsLastPeriod")

  return (
    <section aria-labelledby="sf-engagement" className="grid gap-4">
      <div className="border-b pb-2">
        <h2 id="sf-engagement" className="text-sm font-semibold tracking-wide uppercase">
          {t("engagement.heading")}
        </h2>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <OverviewKpiCard
          label={t("engagement.avgSession")}
          value={formatDuration(data.engagement.avgSessionSeconds.value, tEngagement, format)}
          delta={
            <Delta
              current={data.engagement.avgSessionSeconds.value}
              previous={data.engagement.avgSessionSeconds.previous}
              vsLabel={vsLabel}
            />
          }
        />
        <OverviewKpiCard
          label={t("engagement.bounceRate")}
          value={format.percent(data.engagement.bounceRate.value)}
          delta={
            <Delta
              current={data.engagement.bounceRate.value}
              previous={data.engagement.bounceRate.previous}
              invert
              pointDiff
              vsLabel={vsLabel}
            />
          }
        />
        <OverviewKpiCard
          label={t("engagement.productViews")}
          value={format.number(data.engagement.productViews.total)}
          delta={
            <Delta
              current={data.engagement.productViews.total}
              previous={data.engagement.productViews.previous}
              vsLabel={vsLabel}
            />
          }
        />
      </div>

      <FunnelCard funnel={data.funnel} />

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-sm font-semibold tracking-wide uppercase">{t("topProducts.heading")}</CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            {data.topProducts.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("topProducts.product")}</TableHead>
                    <TableHead className="text-end">{t("topProducts.views")}</TableHead>
                    <TableHead className="text-end">{t("topProducts.addToCart")}</TableHead>
                    <TableHead className="text-end">{t("topProducts.sold")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topProducts.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="max-w-48 truncate font-medium">
                        <Link to="/products/$productId" params={{ productId: product.productId }} className="hover:underline">
                          {product.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{format.number(product.views)}</TableCell>
                      <TableCell className="text-end tabular-nums">{format.number(product.addToCart)}</TableCell>
                      <TableCell className="text-end tabular-nums">{format.number(product.units)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("topProducts.empty")}</p>
            )}
          </CardContent>
          <CardFooter className="border-t pt-3">
            <Link to="/reports" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              {t("topProducts.viewAnalytics")}
              <ArrowRightIcon className="size-3.5 cn-rtl-flip" aria-hidden="true" />
            </Link>
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-sm font-semibold tracking-wide uppercase">{t("health.heading")}</CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <ul className="grid gap-2.5">
              {data.health.map((item) => {
                const labelKey = `${item.key}${item.ok ? "Ok" : "Missing"}` as const
                return (
                  <li key={item.key}>
                    <Link
                      to={item.href}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-muted"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.ok ? (
                          <CheckCircle2Icon className="size-4 shrink-0 text-success" aria-hidden="true" />
                        ) : (
                          <AlertTriangleIcon className="size-4 shrink-0 text-warning" aria-hidden="true" />
                        )}
                        <span className={cn("truncate", !item.ok && "font-medium text-foreground")}>{t(`health.items.${labelKey}`)}</span>
                      </span>
                      {!item.ok ? <ArrowRightIcon className="size-3.5 shrink-0 text-muted-foreground cn-rtl-flip" aria-hidden="true" /> : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </CardContent>
          <CardFooter className="border-t pt-3">
            <Link to="/online-store/builder" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              {t("health.completeSetup")}
              <ArrowRightIcon className="size-3.5 cn-rtl-flip" aria-hidden="true" />
            </Link>
          </CardFooter>
        </Card>
      </div>
    </section>
  )
}

function relativeTime(
  iso: string,
  t: ReturnType<typeof useTranslations<"admin.storefrontPage.overview.activity">>,
  format: ReturnType<typeof useFormat>,
): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
  if (diffMin < 1) return t("justNow")
  if (diffMin < 60) return t("minutesAgo", { count: format.number(diffMin) })
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return t("hoursAgo", { count: format.number(diffHours) })
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays <= 7) return t("daysAgo", { count: format.number(diffDays) })
  return format.date(iso)
}

export function RecentActivitySection({ activities }: { activities: StorefrontOverviewData["activities"] }) {
  const t = useTranslations("admin.storefrontPage.overview.activity")
  const format = useFormat()
  const [open, setOpen] = useState(false)
  const preview = activities.slice(0, 5)

  const renderRow = (item: StorefrontOverviewData["activities"][number]) => (
    <li key={item.id}>
      <Link
        to={item.href}
        className="flex items-center justify-between gap-4 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 shrink-0 rounded-full",
              item.type === "order_placed" ? "bg-success" : item.type === "product_published" ? "bg-primary" : "bg-chart-2",
            )}
          />
          <span className="truncate font-medium">{t(`types.${item.type}`, { title: item.title })}</span>
          {item.detail ? <span className="hidden truncate text-xs text-muted-foreground sm:inline">· {item.detail}</span> : null}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {relativeTime(item.timestamp, t, format)}
        </span>
      </Link>
    </li>
  )

  return (
    <section aria-labelledby="sf-activity" className="grid gap-3">
      <Card>
        <CardHeader>
          <CardTitle id="sf-activity" className="text-sm font-semibold tracking-wide uppercase">
            {t("heading")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {preview.length > 0 ? (
            <ul className="divide-y divide-border/50">{preview.map(renderRow)}</ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
          )}
        </CardContent>
        {activities.length > 0 ? (
          <CardFooter className="border-t pt-3">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
              {t("viewAll")}
              <ArrowRightIcon className="size-3.5 cn-rtl-flip" aria-hidden="true" />
            </Button>
          </CardFooter>
        ) : null}
      </Card>

      {open ? (
        <Dialog open onOpenChange={(next) => (next ? null : setOpen(false))}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("dialogTitle")}</DialogTitle>
              <DialogDescription>{t("dialogDescription")}</DialogDescription>
            </DialogHeader>
            <ul className="divide-y divide-border/50">{activities.map(renderRow)}</ul>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  )
}
