import { useTranslations } from "@bagdad/i18n"
import { Badge } from "@bagdad/ui/elements/badge"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { Card, CardContent } from "@bagdad/ui/elements/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@bagdad/ui/elements/dropdown-menu"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@bagdad/ui/elements/tabs"
import { DetailsPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { confirm, toast } from "@bagdad/ui/overlays"
import { usePermission } from "@bagdad/ui/permissions"
import { createFileRoute, getRouteApi, Link, useNavigate, useRouter } from "@tanstack/react-router"
import { BoxIcon, ChevronRightIcon, EllipsisIcon, ExternalLinkIcon, PackageMinusIcon, PackagePlusIcon, PencilIcon } from "lucide-react"
import { Fragment, useState } from "react"

import { AdjustStockDialog, type AdjustTarget } from "../components/inventory/adjust-dialog"
import { SeoTab, storefrontProductUrl } from "../components/product-details/seo-tab"
import { StockInLink } from "../components/product-details/stock-in-link"
import { StockTab } from "../components/product-details/stock-tab"
import { SummaryTab } from "../components/product-details/summary-tab"
import { VariationsTab } from "../components/product-details/variations-tab"
import { LoadError } from "../components/shared"
import { ApiError, api, mediaUrl } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { useFormat, useLang } from "../lib/format"
import { loadLibraries } from "../lib/libraries"
import { type ProductDetail, type ProductSummary, variantLabel } from "../lib/product-detail"
import { ProductStatusBadge } from "./products.index"

const tabs = ["summary", "variations", "stock", "seo"] as const
type Tab = (typeof tabs)[number]

const productRoute = getRouteApi("/products/$productId")

export const Route = createFileRoute("/products/$productId/")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => ((tabs as readonly unknown[]).includes(search.tab) && search.tab !== "summary" ? { tab: search.tab as Tab } : {}),
  loader: async ({ params }) => {
    const [summary, libraries] = await Promise.all([
      api.get<ProductSummary>(`/admin/products/${params.productId}/summary`).catch(() => null),
      loadLibraries(),
    ])
    return { summary, libraries }
  },
  pendingComponent: DetailsPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: ProductDetailsPage,
})

function ProductDetailsPage() {
  const t = useTranslations("admin.productDetails")
  const pf = useTranslations("admin.productForm")
  const common = useTranslations("admin.common")
  const inv = useTranslations("admin.inventory")
  const pt = useTranslations("admin.products")
  const errorText = useApiErrorText()
  const format = useFormat()
  const lang = useLang()
  const router = useRouter()
  const navigate = useNavigate()
  const { product } = productRoute.useLoaderData()
  const { summary, libraries } = Route.useLoaderData()
  const { tab = "summary" } = Route.useSearch()
  const canWrite = usePermission("product.write")
  const canDelete = usePermission("product.delete")
  const [target, setTarget] = useState<AdjustTarget | null>(null)

  const active = product.variants.filter((variant) => variant.status === "active")
  const published = product.storefront?.status === "published"
  const image = product.images.find((item) => item.isPrimary) ?? product.images[0]
  const trail = summary?.categoryTrail.length ? summary.categoryTrail.map((step) => step.name) : [product.categoryName]
  const price = product.priceMin === product.priceMax ? format.money(product.priceMin) : `${format.money(product.priceMin)} - ${format.money(product.priceMax)}`

  const adjust = (variant: ProductDetail["variants"][number]) =>
    setTarget({ variantId: variant.id, name: variantLabel(variant, lang), onHand: variant.stockQuantity, continueSelling: variant.continueSelling })

  async function setStatus(status: "active" | "archived") {
    try {
      await api.patch(`/admin/products/${product.id}`, { status })
      toast.success(status === "archived" ? t("archived", { name: product.name }) : t("restored", { name: product.name }))
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof ApiError ? errorText(error) : common("saveFailed"))
    }
  }

  async function remove() {
    const done = await confirm({
      title: pf("deleteTitle", { name: product.name }),
      description: pf("deleteDescription"),
      confirmLabel: pf("delete"),
      destructive: true,
      action: () => api.delete(`/admin/products/${product.id}`),
    })
    if (!done) return
    toast.success(pf("deleted", { name: product.name }))
    await navigate({ to: "/products" })
  }

  return (
    <PageContainer>
      <PageHeader
        title={product.name}
        actions={
          <>
            {canWrite ? (
              <Link to="/products/$productId/edit" params={{ productId: product.id }} className={buttonVariants()}>
                <PencilIcon aria-hidden="true" />
                {common("edit")}
              </Link>
            ) : null}
            {canWrite && active.length > 0 ? <StockInLink variants={active} icon={<PackagePlusIcon aria-hidden="true" />} /> : null}
            {canWrite && active.length === 1 ? (
              <Button type="button" variant="outline" onClick={() => adjust(active[0]!)}>
                <PackageMinusIcon aria-hidden="true" />
                {inv("adjustStock")}
              </Button>
            ) : null}
            {canWrite && active.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button type="button" variant="outline" />}>
                  <PackageMinusIcon aria-hidden="true" />
                  {inv("adjustStock")}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {active.map((variant) => (
                    <DropdownMenuItem key={variant.id} onClick={() => adjust(variant)}>
                      {variantLabel(variant, lang)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {published && product.storefront ? (
              <a href={storefrontProductUrl(product.storefront.slug)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
                <ExternalLinkIcon aria-hidden="true" />
                {t("viewOnStorefront")}
              </a>
            ) : null}
            {canWrite || canDelete ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon" aria-label={t("moreActions")} />}>
                  <EllipsisIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canWrite ? (
                    <DropdownMenuItem onClick={() => void setStatus(product.status === "archived" ? "active" : "archived")}>
                      {product.status === "archived" ? t("restore") : t("archive")}
                    </DropdownMenuItem>
                  ) : null}
                  {canWrite && canDelete ? <DropdownMenuSeparator /> : null}
                  {canDelete ? (
                    <DropdownMenuItem variant="destructive" onClick={() => void remove()}>
                      {pf("delete")}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {image ? (
            <img src={mediaUrl(image.url)} alt={image.altText ?? ""} width={96} height={96} className="size-24 shrink-0 rounded-lg border object-cover" />
          ) : (
            <span title={pt("noImage")} className="flex size-24 shrink-0 items-center justify-center rounded-lg border bg-muted text-muted-foreground">
              <BoxIcon aria-hidden="true" className="size-8" />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <ProductStatusBadge status={product.status} />
              {product.storefront ? <Badge variant={published ? "secondary" : "outline"}>{published ? t("publishedOnline") : t("notPublished")}</Badge> : <Badge variant="outline">{t("notPublished")}</Badge>}
              {product.storefront?.isFeatured ? <Badge variant="outline">{t("featured")}</Badge> : null}
            </div>
            <nav aria-label={t("categoryTrail")} className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
              {trail.map((name, index) => (
                <Fragment key={`${index}-${name}`}>
                  {index > 0 ? <ChevronRightIcon className="size-3.5 rtl:rotate-180" aria-hidden="true" /> : null}
                  <span>{name}</span>
                </Fragment>
              ))}
            </nav>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:flex sm:flex-wrap">
              <Quick label={t("sku")}>{product.variantCount > 1 ? pt("variantsCount", { count: product.variantCount }) : <span className="font-mono text-xs">{product.sku ?? "-"}</span>}</Quick>
              <Quick label={t("price")}>{price}</Quick>
              <Quick label={t("stock")}>{format.number(product.stockTotal)}</Quick>
            </dl>
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(value) => void navigate({ to: "/products/$productId", params: { productId: product.id }, search: value === "summary" ? {} : { tab: value as Tab }, replace: true })}>
        <TabsList variant="line" className="max-w-full">
          {tabs.map((name) => (
            <TabsTrigger key={name} value={name} className="flex-none px-3">
              {t(`tabs.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="summary" className="pt-4">
          <SummaryTab product={product} summary={summary} libraries={libraries} />
        </TabsContent>
        <TabsContent value="variations" className="pt-4">
          <VariationsTab product={product} />
        </TabsContent>
        <TabsContent value="stock" className="pt-4">
          <StockTab product={product} />
        </TabsContent>
        <TabsContent value="seo" className="pt-4">
          <SeoTab product={product} canEdit={canWrite} />
        </TabsContent>
      </Tabs>
      {target ? <AdjustStockDialog target={target} onClose={() => setTarget(null)} onDone={() => router.invalidate()} /> : null}
    </PageContainer>
  )
}

function Quick({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  )
}
