import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { Link } from "@tanstack/react-router"
import { BanknoteIcon, BoxesIcon, PercentIcon, ReceiptIcon, ShoppingBagIcon, WarehouseIcon } from "lucide-react"

import type { Libraries } from "../../lib/libraries"
import { type ProductDetail, type ProductSummary } from "../../lib/product-detail"
import { mediaUrl } from "../../lib/api"
import { useFormat, useLang } from "../../lib/format"
import { OrderStatusBadge, StatCard } from "../shared"
import { Sparkline } from "./sparkline"

export function SummaryTab({ product, summary, libraries }: { product: ProductDetail; summary: ProductSummary | null; libraries: Libraries }) {
  const t = useTranslations("admin.productDetails")
  const format = useFormat()
  const lang = useLang()
  const pick = (bn: string, en: string) => (lang === "bn" ? bn || en : en || bn)

  const unitIds = [...new Set(product.variants.map((variant) => variant.unitId))]
  const unitNames = unitIds.map((id) => libraries.units.find((unit) => unit.id === id)).filter((unit) => unit !== undefined).map((unit) => pick(unit.nameBn, unit.nameEn))
  const optionRows = product.options.map((option) => {
    const entry = libraries.options.find((item) => item.id === option.optionId)
    return {
      id: option.optionId,
      name: pick(option.nameBn, option.nameEn),
      values: option.valueIds.map((id) => entry?.values.find((value) => value.id === id)).filter((value) => value !== undefined).map((value) => pick(value.labelBn, value.labelEn)),
    }
  })
  const attributeRows = product.attributes.flatMap((item) => {
    const entry = libraries.attributes.find((attribute) => attribute.id === item.attributeId)
    const value = entry?.values.find((candidate) => candidate.id === item.valueId)
    return entry && value ? [{ id: item.attributeId, name: pick(entry.nameBn, entry.nameEn), value: pick(value.labelBn, value.labelEn) }] : []
  })
  const images = [...product.images].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))

  return (
    <div className="flex flex-col gap-6">
      {summary ? (
        <>
          <section aria-label={t("kpiLabel", { days: format.number(summary.days) })} className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label={t("unitsSold")} value={format.number(summary.sold.units)} note={t("lastDays", { days: format.number(summary.days) })} icon={ShoppingBagIcon} />
            <StatCard label={t("revenue")} value={format.money(summary.sold.revenue)} note={t("lastDays", { days: format.number(summary.days) })} icon={BanknoteIcon} />
            <StatCard label={t("orders")} value={format.number(summary.sold.orders)} note={t("lastDays", { days: format.number(summary.days) })} icon={ReceiptIcon} />
            <StatCard label={t("inStock")} value={format.number(summary.stock.onHand)} note={t("unitsOnHand")} icon={BoxesIcon} />
            <StatCard
              label={t("stockValue")}
              value={format.money(summary.stock.retailValue)}
              note={summary.stock.costValue === null ? t("atPrice") : t("atCost", { amount: format.money(summary.stock.costValue) })}
              icon={WarehouseIcon}
            />
            <StatCard
              label={t("margin")}
              value={summary.sold.marginPercent === null ? "-" : format.percent(summary.sold.marginPercent)}
              note={summary.sold.marginPercent === null ? t("marginUnknown") : t("marginNote")}
              icon={PercentIcon}
            />
          </section>
          <Card>
            <CardHeader>
              <CardTitle>{t("trendTitle")}</CardTitle>
              <CardDescription>{t("trendDescription", { days: format.number(summary.days) })}</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.sold.units === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t("noSales", { days: format.number(summary.days) })}</p>
              ) : (
                <Sparkline values={summary.daily.map((day) => day.revenue)} label={t("trendLabel", { days: format.number(summary.days) })} className="h-24 w-full" />
              )}
              <div className="mt-2 flex justify-between text-xs text-muted-foreground tabular-nums">
                <span>{format.date(summary.daily[0]?.date ?? "")}</span>
                <span>{format.date(summary.daily.at(-1)?.date ?? "")}</span>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <p className="text-sm text-destructive">{t("summaryFailed")}</p>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("descriptionTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {product.description ? <p className="text-sm leading-relaxed whitespace-pre-line wrap-break-word">{product.description}</p> : <p className="text-sm text-muted-foreground">{t("noDescription")}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("mediaTitle")}</CardTitle>
              <CardDescription>{t("mediaDescription", { count: images.length })}</CardDescription>
            </CardHeader>
            <CardContent>
              {images.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noMedia")}</p>
              ) : (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {images.map((image, index) => (
                    <li key={image.id} className="relative overflow-hidden rounded-lg border bg-muted">
                      <img src={mediaUrl(image.url)} alt={image.altText || t("imageAlt", { number: index + 1 })} loading="lazy" className="aspect-square w-full object-cover" />
                      {image.isPrimary ? (
                        <Badge variant="secondary" className="absolute start-2 top-2">
                          {t("primaryImage")}
                        </Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("recentOrdersTitle")}</CardTitle>
              <CardDescription>{t("recentOrdersDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              {!summary || summary.recentOrders.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noOrders")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("order")}</TableHead>
                      <TableHead className="hidden sm:table-cell">{t("customer")}</TableHead>
                      <TableHead>{t("status")}</TableHead>
                      <TableHead className="text-end">{t("quantity")}</TableHead>
                      <TableHead className="text-end">{t("amount")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.recentOrders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell>
                          <Link to="/orders/$orderId" params={{ orderId: order.id }} className="font-medium text-primary hover:underline">
                            {order.orderNumber}
                          </Link>
                          <div className="text-xs text-muted-foreground tabular-nums">{format.date(order.placedAt)}</div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">{order.customerName}</TableCell>
                        <TableCell>
                          <OrderStatusBadge status={order.orderStatus} />
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{format.number(order.quantity)}</TableCell>
                        <TableCell className="text-end tabular-nums">{format.money(order.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("organizationTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm">
                <Fact label={t("category")}>{product.categoryName}</Fact>
                <Fact label={t("unit")}>{unitNames.length > 0 ? unitNames.join(", ") : "-"}</Fact>
                {optionRows.map((option) => (
                  <Fact key={option.id} label={option.name}>
                    <span className="flex flex-wrap gap-1.5">
                      {option.values.map((value) => (
                        <Badge key={value} variant="outline" className="font-normal">
                          {value}
                        </Badge>
                      ))}
                    </span>
                  </Fact>
                ))}
                {attributeRows.map((attribute) => (
                  <Fact key={attribute.id} label={attribute.name}>
                    {attribute.value}
                  </Fact>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-break-word font-medium">{children}</dd>
    </div>
  )
}
