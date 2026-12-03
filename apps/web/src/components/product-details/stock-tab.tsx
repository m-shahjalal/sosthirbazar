import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button } from "@bagdad/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"
import { Link, useRouter } from "@tanstack/react-router"
import { ChevronLeftIcon, ChevronRightIcon, PackageMinusIcon, PackagePlusIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { usePermission } from "@bagdad/ui/permissions"

import { api } from "../../lib/api"
import { useFormat, useLang } from "../../lib/format"
import { type ProductDetail, type ProductVariant, variantLabel } from "../../lib/product-detail"
import { stockLevelOf } from "../../lib/stock"
import { AdjustStockDialog, type AdjustTarget } from "../inventory/adjust-dialog"
import { StockInLink } from "./stock-in-link"

interface StockMovement {
  id: string
  variantId: string
  sku: string
  titleBn: string
  titleEn: string
  delta: number
  reason: string
  note: string | null
  orderId: string | null
  orderNumber: string | null
  actorName: string | null
  createdAt: string
}

const pageSize = 10
const knownReasons = ["count", "received", "damaged", "expired", "correction", "order", "cancel", "refund"] as const

export function StockTab({ product }: { product: ProductDetail }) {
  const t = useTranslations("admin.productForm")
  const d = useTranslations("admin.productDetails")
  const levelLabel = useTranslations("admin.stockLevel")
  const format = useFormat()
  const lang = useLang()
  const router = useRouter()
  const canAdjust = usePermission("product.write")
  const [target, setTarget] = useState<AdjustTarget | null>(null)
  const active = product.variants.filter((variant) => variant.status === "active")
  const adjust = (variant: ProductVariant) =>
    setTarget({ variantId: variant.id, name: variantLabel(variant, lang), onHand: variant.stockQuantity, continueSelling: variant.continueSelling })

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("stockTitle")}</CardTitle>
          <CardDescription>{t("stockDescription", { count: active.length })}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{d("variation")}</TableHead>
                <TableHead>{d("sku")}</TableHead>
                <TableHead className="text-end">{t("stockOnHand")}</TableHead>
                <TableHead className="text-end">{d("lowStockAt")}</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">{d("actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {active.map((variant) => {
                const level = stockLevelOf(variant.stockQuantity, variant.lowStockThreshold)
                return (
                  <TableRow key={variant.id}>
                    <TableCell className="font-medium">{variantLabel(variant, lang)}</TableCell>
                    <TableCell className="font-mono text-xs">{variant.sku}</TableCell>
                    <TableCell className="text-end whitespace-nowrap tabular-nums">
                      <span className="inline-flex items-center justify-end gap-2">
                        {level !== "in" ? <Badge variant={level === "out" ? "destructive" : "outline"}>{levelLabel(level)}</Badge> : null}
                        <span className="font-semibold">{format.number(variant.stockQuantity)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">{format.number(variant.lowStockThreshold)}</TableCell>
                    <TableCell className="text-end">
                      {canAdjust ? (
                        <Button type="button" variant="outline" size="sm" aria-label={t("stockAdjustLabel", { name: variantLabel(variant, lang) })} onClick={() => adjust(variant)}>
                          <PackageMinusIcon aria-hidden="true" />
                          {t("stockAdjust")}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {canAdjust ? (
            <div className="flex flex-wrap gap-2">
              <StockInLink variants={active} variant="outline" icon={<PackagePlusIcon aria-hidden="true" />} />
              <Link to="/products/inventory" className="inline-flex h-8 items-center text-sm text-primary hover:underline">
                {t("stockInventory")}
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <Ledger product={product} />
      {target ? <AdjustStockDialog target={target} onClose={() => setTarget(null)} onDone={() => router.invalidate()} /> : null}
    </div>
  )
}

/** The stock ledger of every variant, newest first, one page at a time. Reloads when the on hand stock changes. */
function Ledger({ product }: { product: ProductDetail }) {
  const t = useTranslations("admin.productForm")
  const d = useTranslations("admin.productDetails")
  const format = useFormat()
  const lang = useLang()
  const [variantId, setVariantId] = useState("")
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<StockMovement[]>([])
  const [total, setTotal] = useState(0)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const stock = product.variants.reduce((sum, variant) => sum + variant.stockQuantity, 0)

  const load = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    if (variantId) query.set("variantId", variantId)
    return api.get<{ movements: StockMovement[]; total: number }>(`/admin/products/${product.id}/stock-movements?${query}`)
  }, [product.id, page, variantId])

  useEffect(() => {
    let stale = false
    setState("loading")
    load().then(
      (result) => {
        if (stale) return
        setRows(result.movements)
        setTotal(result.total)
        setState("ready")
      },
      () => !stale && setState("error"),
    )
    return () => {
      stale = true
    }
    // stock changes whenever a movement is added from this page
  }, [load, stock])

  const pages = Math.max(1, Math.ceil(total / pageSize))
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1
  const reasonLabel = (movement: StockMovement) =>
    movement.note === "Opening balance" ? t("historyOpeningBalance") : (knownReasons as readonly string[]).includes(movement.reason) ? t(`reasons.${movement.reason as (typeof knownReasons)[number]}`) : movement.reason

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("historyTitle")}</CardTitle>
        <CardDescription>{t("historyDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {product.variants.length > 1 ? (
          <label className="grid max-w-xs gap-1 text-sm">
            <span className="text-xs text-muted-foreground">{d("filterVariation")}</span>
            <select
              value={variantId}
              onChange={(event) => {
                setVariantId(event.target.value)
                setPage(1)
              }}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="">{d("allVariations")}</option>
              {product.variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variantLabel(variant, lang)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {state === "error" ? <p className="text-sm text-destructive">{t("historyFailed")}</p> : null}
        {state === "ready" && rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p> : null}
        {rows.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{d("when")}</TableHead>
                <TableHead>{d("reason")}</TableHead>
                {product.variants.length > 1 ? <TableHead className="hidden md:table-cell">{d("variation")}</TableHead> : null}
                <TableHead className="hidden lg:table-cell">{d("note")}</TableHead>
                <TableHead className="hidden sm:table-cell">{d("by")}</TableHead>
                <TableHead className="text-end">{d("change")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={state === "loading" ? "opacity-60" : undefined}>
              {rows.map((movement) => (
                <TableRow key={movement.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">{format.dateTime(movement.createdAt)}</TableCell>
                  <TableCell>
                    <div className="font-medium">{reasonLabel(movement)}</div>
                    {movement.orderId && movement.orderNumber ? (
                      <Link to="/orders/$orderId" params={{ orderId: movement.orderId }} className="text-xs text-primary hover:underline">
                        {t("historyOrder", { number: movement.orderNumber })}
                      </Link>
                    ) : null}
                  </TableCell>
                  {product.variants.length > 1 ? <TableCell className="hidden md:table-cell">{variantLabel(movement, lang)}</TableCell> : null}
                  <TableCell className="hidden max-w-64 lg:table-cell">
                    <span className="line-clamp-2 text-xs wrap-break-word text-muted-foreground">{movement.note && movement.note !== "Opening balance" ? movement.note : "-"}</span>
                  </TableCell>
                  <TableCell className="hidden text-xs sm:table-cell">{movement.actorName ?? "-"}</TableCell>
                  <TableCell className={`text-end font-semibold tabular-nums ${movement.delta > 0 ? "text-success" : "text-destructive"}`}>
                    {movement.delta > 0 ? "+" : "-"}
                    {format.number(Math.abs(movement.delta))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
        {total > pageSize ? (
          <nav aria-label={d("ledgerPages")} className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground tabular-nums">{d("range", { from: format.number(first), to: format.number(Math.min(page * pageSize, total)), total: format.number(total) })}</span>
            <span className="flex items-center gap-2">
              {state === "loading" ? <Spinner /> : null}
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                <ChevronLeftIcon className="rtl:rotate-180" aria-hidden="true" />
                {d("previous")}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>
                {d("next")}
                <ChevronRightIcon className="rtl:rotate-180" aria-hidden="true" />
              </Button>
            </span>
          </nav>
        ) : null}
      </CardContent>
    </Card>
  )
}
