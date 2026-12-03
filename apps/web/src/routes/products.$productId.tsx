import { useTranslations } from "@sosthirbazar/i18n"
import { Badge } from "@sosthirbazar/ui/elements/badge"
import { Button, buttonVariants } from "@sosthirbazar/ui/elements/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { Spinner } from "@sosthirbazar/ui/elements/spinner"
import { usePermission } from "@sosthirbazar/ui/permissions"
import { FormPage, FormPageSkeleton, NotFoundState, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { confirm, toast } from "@sosthirbazar/ui/overlays"
import { createFileRoute, Link, notFound, useNavigate, useRouter } from "@tanstack/react-router"
import { useCallback, useEffect, useState } from "react"

import {
  type CategoryOption,
  ProductFields,
  type ProductValues,
  productPayload,
  StatusCard,
  UnsavedHint,
  useProductForm,
} from "../components/product-form"
import { AdjustStockDialog, type AdjustTarget } from "../components/inventory/adjust-dialog"
import { routerLink } from "../components/router-link"
import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { loadLibraries } from "../lib/libraries"
import { stockLevelOf } from "../lib/stock"
import { type RowErrors, validateRows, type VariantRow } from "../lib/variants"
import { ProductStatusBadge } from "./products.index"

interface ProductVariant {
  id: string
  sku: string
  barcode: string | null
  price: number
  compareAtPrice: number | null
  costPrice: number | null
  unitId: string
  unitQuantity: number
  stockQuantity: number
  lowStockThreshold: number
  continueSelling: boolean
  approximateWeight: boolean
  imageId: string | null
  status: "active" | "archived"
  titleBn: string
  titleEn: string
  optionValues: { optionId: string; valueId: string }[]
  orderCount: number
}

interface ProductDetail {
  id: string
  name: string
  description: string | null
  categoryId: string
  categoryName: string
  status: string
  sku: string | null
  variantCount: number
  options: { optionId: string; valueIds: string[] }[]
  variants: ProductVariant[]
  attributes: { attributeId: string; valueId: string }[]
  images: { id: string; url: string; altText: string | null; isPrimary: boolean }[]
}

export const Route = createFileRoute("/products/$productId")({
  loader: async ({ params }) => {
    try {
      const [{ product }, { categories }, libraries] = await Promise.all([
        api.get<{ product: ProductDetail }>(`/admin/products/${params.productId}`),
        api.get<{ categories: CategoryOption[] }>("/admin/categories"),
        loadLibraries(),
      ])
      return { product, categories, libraries }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  pendingComponent: FormPageSkeleton,
  notFoundComponent: ProductNotFound,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: EditProductPage,
})

function ProductNotFound() {
  const t = useTranslations("admin.productForm")
  return (
    <PageContainer>
      <PageHeader title={t("notFound")} back={{ href: "/products", label: t("back") }} renderLink={routerLink} />
      <NotFoundState headingLevel={2} title={t("notFound")} description={t("notFoundDescription")} />
    </PageContainer>
  )
}

function toRow(variant: ProductVariant): VariantRow {
  return {
    key: variant.id,
    id: variant.id,
    sku: variant.sku,
    barcode: variant.barcode ?? "",
    price: variant.price,
    compareAtPrice: variant.compareAtPrice,
    costPrice: variant.costPrice,
    unitId: variant.unitId,
    unitQuantity: variant.unitQuantity,
    stockQuantity: variant.stockQuantity,
    lowStockThreshold: variant.lowStockThreshold,
    continueSelling: variant.continueSelling,
    approximateWeight: variant.approximateWeight,
    imageId: variant.imageId,
    status: variant.status,
    optionValues: variant.optionValues,
    orderCount: variant.orderCount,
  }
}

function toValues(product: ProductDetail): ProductValues {
  return {
    name: product.name,
    categoryId: product.categoryId,
    description: product.description ?? "",
    status: product.status,
    options: product.options.map((option) => ({ optionId: option.optionId, valueIds: option.valueIds })),
    variants: product.variants.map(toRow),
    attributes: Object.fromEntries(product.attributes.map((attribute) => [attribute.attributeId, attribute.valueId])),
    images: product.images.map(({ id, url, altText, isPrimary }) => ({ id, url, altText, isPrimary })),
  }
}

function EditProductPage() {
  const t = useTranslations("admin.productForm")
  const v = useTranslations("admin.variants")
  const pt = useTranslations("admin.products")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const { product, categories, libraries } = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()
  const [rowErrors, setRowErrors] = useState<RowErrors>({})

  const form = useProductForm({
    defaultValues: toValues(product),
    onSubmit: async (values) => {
      const problems = validateRows(values.variants)
      setRowErrors(problems)
      if (Object.keys(problems).length > 0) {
        toast.error(v("errors.form"))
        return
      }
      try {
        await api.put(`/admin/products/${product.id}`, productPayload(values))
        toast.success(t("saved", { name: values.name.trim() }))
        // Reload what was saved (new variant ids, archived rows) and make it the form's saved state.
        const fresh = await api.get<{ product: ProductDetail }>(`/admin/products/${product.id}`)
        form.reset(toValues(fresh.product))
        setRowErrors({})
        await router.invalidate()
      } catch (error) {
        if (error instanceof ApiError && typeof error.details.variantIndex === "number") {
          const row = values.variants[error.details.variantIndex]
          const field = error.details.field === "barcode" ? "barcode" : "sku"
          if (row && (error.code === "SKU_TAKEN" || error.code === "BARCODE_TAKEN")) setRowErrors({ [row.key]: { [field]: "taken" } })
        }
        toast.error(error instanceof ApiError ? errorText(error) : common("saveFailed"))
      }
    },
  })

  const canDelete = usePermission("product.delete")

  async function remove() {
    const done = await confirm({
      title: t("deleteTitle", { name: product.name }),
      description: t("deleteDescription"),
      confirmLabel: t("delete"),
      destructive: true,
      action: () => api.delete(`/admin/products/${product.id}`),
    })
    if (!done) return
    toast.success(t("deleted", { name: product.name }))
    await navigate({ to: "/products" })
  }

  const meta = product.variantCount > 1 ? pt("variantsCount", { count: product.variantCount }) : (product.sku ?? "")

  return (
    <form.AppForm>
      <form.Root className="contents" summary={false}>
        <FormPage
          header={
            <PageHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {product.name}
                  <ProductStatusBadge status={product.status} />
                </span>
              }
              description={`${product.categoryName} · ${meta}`}
              back={{ href: "/products", label: t("back") }}
              renderLink={routerLink}
              actions={
                canDelete ? (
                  <Button type="button" variant="destructive" onClick={() => void remove()}>
                    {t("delete")}
                  </Button>
                ) : null
              }
            />
          }
          aside={
            <>
              <StatusCard form={form} />
              <StockCard variants={product.variants.filter((variant) => variant.status === "active")} />
            </>
          }
          actions={
            <>
              <UnsavedHint form={form} />
              <Link to="/products" className={buttonVariants({ variant: "outline" })}>
                {common("cancel")}
              </Link>
              <form.SubmitButton>{common("save")}</form.SubmitButton>
            </>
          }
        >
          <ProductFields form={form} categories={categories} libraries={libraries} rowErrors={rowErrors} />
          <StockHistoryCard productId={product.id} variants={product.variants} stock={product.variants.reduce((sum, variant) => sum + variant.stockQuantity, 0)} />
        </FormPage>
      </form.Root>
    </form.AppForm>
  )
}

/** On hand and low stock level per variant. Stock only changes through the Adjust dialog, which asks for a reason. */
function StockCard({ variants }: { variants: ProductVariant[] }) {
  const t = useTranslations("admin.productForm")
  const levelLabel = useTranslations("admin.stockLevel")
  const format = useFormat()
  const lang = useLang()
  const router = useRouter()
  const canAdjust = usePermission("product.write")
  const [target, setTarget] = useState<AdjustTarget | null>(null)
  const label = (item: ProductVariant) => [lang === "bn" ? item.titleBn : item.titleEn, item.sku].filter(Boolean).join(" · ") || t("stockDefaultVariant")
  const name = (item: ProductVariant) => (lang === "bn" ? item.titleBn : item.titleEn) || item.sku
  return (
    <Card id="stock">
      <CardHeader>
        <CardTitle>{t("stockTitle")}</CardTitle>
        <CardDescription>{t("stockDescription", { count: variants.length })}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <ul className="grid gap-3">
          {variants.map((variant) => {
            const level = stockLevelOf(variant.stockQuantity, variant.lowStockThreshold)
            return (
              <li key={variant.id} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate text-sm font-medium">{label(variant)}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="text-base font-semibold tabular-nums text-foreground" aria-label={`${t("stockOnHand")}: ${format.number(variant.stockQuantity)}`}>
                      {format.number(variant.stockQuantity)}
                    </span>
                    {level !== "in" ? <Badge variant={level === "out" ? "destructive" : "outline"}>{levelLabel(level)}</Badge> : null}
                    <span>{t("stockLowAt", { count: variant.lowStockThreshold })}</span>
                  </span>
                </div>
                {canAdjust ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t("stockAdjustLabel", { name: label(variant) })}
                    onClick={() => setTarget({ variantId: variant.id, name: name(variant), onHand: variant.stockQuantity, continueSelling: variant.continueSelling })}
                  >
                    {t("stockAdjust")}
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
        <Link to="/products/inventory" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          {t("stockInventory")}
        </Link>
      </CardContent>
      {target ? <AdjustStockDialog target={target} onClose={() => setTarget(null)} onDone={() => router.invalidate()} /> : null}
    </Card>
  )
}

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

const historyPageSize = 10
const knownReasons = ["count", "received", "damaged", "expired", "correction", "order", "cancel", "refund"] as const

/** Recent stock movements of every variant, newest first. Reloads when the stock changes; "Show more" appends the next page. */
function StockHistoryCard({ productId, variants, stock }: { productId: string; variants: ProductVariant[]; stock: number }) {
  const t = useTranslations("admin.productForm")
  const format = useFormat()
  const lang = useLang()
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [total, setTotal] = useState(0)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [more, setMore] = useState(false)

  const load = useCallback(
    async (page: number) => {
      const result = await api.get<{ movements: StockMovement[]; total: number }>(
        `/admin/products/${productId}/stock-movements?page=${page}&pageSize=${historyPageSize}`,
      )
      setTotal(result.total)
      setMovements((current) => (page === 1 ? result.movements : [...current, ...result.movements]))
    },
    [productId],
  )

  useEffect(() => {
    let stale = false
    load(1).then(
      () => !stale && setState("ready"),
      () => !stale && setState("error"),
    )
    return () => {
      stale = true
    }
    // stock changes whenever a movement is added from this page
  }, [load, stock])

  async function showMore() {
    setMore(true)
    try {
      await load(Math.floor(movements.length / historyPageSize) + 1)
    } catch {
      setState("error")
    } finally {
      setMore(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("historyTitle")}</CardTitle>
        <CardDescription>{t("historyDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {state === "error" ? <p className="text-sm text-destructive">{t("historyFailed")}</p> : null}
        {state === "ready" && movements.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>
        ) : null}
        <ul className="grid gap-3">
          {movements.map((movement) => (
            <li key={movement.id} className="flex items-center justify-between gap-4 text-sm">
              <div className="min-w-0">
                <div className="font-medium">
                  {movement.note === "Opening balance"
                    ? t("historyOpeningBalance")
                    : (knownReasons as readonly string[]).includes(movement.reason)
                      ? t(`reasons.${movement.reason as (typeof knownReasons)[number]}`)
                      : movement.reason}
                  {movement.orderNumber ? (
                    <>
                      {" · "}
                      {movement.orderId ? (
                        <Link
                          to="/orders/$orderId"
                          params={{ orderId: movement.orderId }}
                          className="text-primary hover:underline"
                        >
                          {t("historyOrder", { number: movement.orderNumber })}
                        </Link>
                      ) : null}
                    </>
                  ) : null}
                </div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  {variants.length > 1 ? `${[lang === "bn" ? movement.titleBn : movement.titleEn, movement.sku].filter(Boolean).join(" · ")} · ` : ""}
                  {format.dateTime(movement.createdAt)}
                  {movement.actorName ? ` · ${t("historyBy", { name: movement.actorName })}` : ""}
                </div>
                {movement.note && movement.note !== "Opening balance" ? <p className="mt-0.5 text-xs break-words text-muted-foreground">{movement.note}</p> : null}
              </div>
              <span
                className={`font-semibold tabular-nums ${movement.delta > 0 ? "text-success" : "text-destructive"}`}
              >
                {movement.delta > 0 ? "+" : "-"}
                {format.number(Math.abs(movement.delta))}
              </span>
            </li>
          ))}
        </ul>
        {movements.length < total ? (
          <Button type="button" variant="outline" disabled={more} onClick={() => void showMore()}>
            {more ? <Spinner /> : null}
            {t("historyMore")}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
