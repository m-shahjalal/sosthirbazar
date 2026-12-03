import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bagdad/ui/elements/table"

import { type ProductDetail, variantLabel } from "../../lib/product-detail"
import { useFormat, useLang } from "../../lib/format"
import { stockLevelOf } from "../../lib/stock"

export function VariationsTab({ product }: { product: ProductDetail }) {
  const t = useTranslations("admin.productDetails")
  const common = useTranslations("admin.common")
  const levelLabel = useTranslations("admin.stockLevel")
  const format = useFormat()
  const lang = useLang()
  const dash = "-"
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("variationsTitle")}</CardTitle>
        <CardDescription>{t("variationsDescription", { count: product.variants.length })}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("variation")}</TableHead>
              <TableHead>{t("sku")}</TableHead>
              <TableHead>{t("barcode")}</TableHead>
              <TableHead className="text-end">{t("price")}</TableHead>
              <TableHead className="text-end">{t("compareAt")}</TableHead>
              <TableHead className="text-end">{t("cost")}</TableHead>
              <TableHead className="text-end">{t("stock")}</TableHead>
              <TableHead>{common("status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {product.variants.map((variant) => {
              const level = stockLevelOf(variant.stockQuantity, variant.lowStockThreshold)
              return (
                <TableRow key={variant.id} className={variant.status === "archived" ? "text-muted-foreground" : undefined}>
                  <TableCell className="font-medium">{variantLabel(variant, lang)}</TableCell>
                  <TableCell className="font-mono text-xs">{variant.sku}</TableCell>
                  <TableCell className="font-mono text-xs">{variant.barcode ?? dash}</TableCell>
                  <TableCell className="text-end whitespace-nowrap tabular-nums">{format.money(variant.price)}</TableCell>
                  <TableCell className="text-end whitespace-nowrap tabular-nums">{variant.compareAtPrice === null ? dash : format.money(variant.compareAtPrice)}</TableCell>
                  <TableCell className="text-end whitespace-nowrap tabular-nums">{variant.costPrice === null ? dash : format.money(variant.costPrice)}</TableCell>
                  <TableCell className="text-end whitespace-nowrap tabular-nums">
                    <span className="inline-flex items-center justify-end gap-2">
                      {level !== "in" ? <Badge variant={level === "out" ? "destructive" : "outline"}>{levelLabel(level)}</Badge> : null}
                      {format.number(variant.stockQuantity)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={variant.status === "active" ? "secondary" : "outline"}>{variant.status === "active" ? common("active") : t("archived")}</Badge>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
