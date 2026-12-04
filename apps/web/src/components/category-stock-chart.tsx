import { useTranslations } from "@bagdad/i18n"
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@bagdad/ui/elements/chart"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { topCategories } from "../lib/category-stock"
import { useFormat } from "../lib/format"

const LABEL_MAX = 16
const ROW_HEIGHT = 32

function truncate(text: string) {
  return text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text
}

interface TickProps {
  x?: number
  y?: number
  payload?: { value: string }
}

function CategoryTick({ x = 0, y = 0, payload }: TickProps) {
  const value = payload?.value ?? ""
  return (
    <text x={x} y={y} dy={4} textAnchor="end" className="fill-muted-foreground text-xs">
      <title>{value}</title>
      {truncate(value)}
    </text>
  )
}

/** Stock value per top-level category: top 10 plus "others", height grows with the rows, labels truncated with a hover title. */
export function CategoryStockChart({ rows }: { rows: { name: string; stockValue: number }[] }) {
  const t = useTranslations("admin.dashboard")
  const format = useFormat()
  const data = topCategories(rows, t("categoryOthers"))
  const config = { stockValue: { label: t("categoryLabel"), color: "var(--color-chart-2)" } } satisfies ChartConfig
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: data.length * ROW_HEIGHT + 40 }}>
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 12 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={(value: number) => `৳${format.compact(value)}`} />
        <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={120} interval={0} tick={<CategoryTick />} />
        <ChartTooltip content={<ChartTooltipContent hideIndicator formatter={(value) => format.money(Number(value))} />} />
        <Bar dataKey="stockValue" fill="var(--color-stockValue)" radius={4} barSize={18} />
      </BarChart>
    </ChartContainer>
  )
}
