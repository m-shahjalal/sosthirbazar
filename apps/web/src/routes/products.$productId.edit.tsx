import { useTranslations } from "@bagdad/i18n"
import { Button, buttonVariants } from "@bagdad/ui/elements/button"
import { usePermission } from "@bagdad/ui/permissions"
import { FormPage, FormPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { confirm, toast } from "@bagdad/ui/overlays"
import { createFileRoute, getRouteApi, Link, useNavigate, useRouter } from "@tanstack/react-router"

import {
  type CategoryOption,
  ProductFields,
  type ProductValues,
  productPayload,
  ProductAside,
  productAsideClassName,
  UnsavedHint,
  useProductForm,
  useRowErrors,
} from "../components/product-form"
import { UnsavedGuard } from "../components/unsaved-guard"
import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { loadLibraries } from "../lib/libraries"
import { validateRows, type VariantRow } from "../lib/variants"
import { ProductStatusBadge } from "./products.index"
import type { ProductDetail, ProductVariant } from "../lib/product-detail"

const productRoute = getRouteApi("/products/$productId")

export const Route = createFileRoute("/products/$productId/edit")({
  staticData: { crumbs: [{ label: "admin.common.edit" }] },
  loader: async () => {
    const [{ categories }, libraries] = await Promise.all([api.get<{ categories: CategoryOption[] }>("/admin/categories"), loadLibraries()])
    return { categories, libraries }
  },
  pendingComponent: FormPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: EditProductPage,
})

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
    seoTitle: product.storefront?.seoTitle ?? "",
    seoDescription: product.storefront?.seoDescription ?? "",
    seoKeywords: product.storefront?.seoKeywords ?? "",
  }
}

function EditProductPage() {
  const t = useTranslations("admin.productForm")
  const v = useTranslations("admin.variants")
  const pt = useTranslations("admin.products")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const { product } = productRoute.useLoaderData()
  const { categories, libraries } = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()

  const form = useProductForm({
    defaultValues: toValues(product),
    onSubmit: async (values) => {
      if (variantErrors.report(validateRows(values.variants))) return
      try {
        await api.put(`/admin/products/${product.id}`, productPayload(values))
        toast.success(t("saved", { name: values.name.trim() }))
        form.reset(values)
        variantErrors.setRowErrors({})
        await router.invalidate()
        await navigate({ to: "/products/$productId", params: { productId: product.id } })
      } catch (error) {
        if (error instanceof ApiError && typeof error.details.variantIndex === "number") {
          const row = values.variants[error.details.variantIndex]
          const field = error.details.field === "barcode" ? "barcode" : "sku"
          if (row && (error.code === "SKU_TAKEN" || error.code === "BARCODE_TAKEN")) variantErrors.setRowErrors({ [row.key]: { [field]: "taken" } })
        }
        toast.error(error instanceof ApiError ? errorText(error) : common("saveFailed"))
      }
    },
  })
  const variantErrors = useRowErrors(v("errors.form"))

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
      <UnsavedGuard form={form} />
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
              actions={
                canDelete ? (
                  <Button type="button" variant="destructive" onClick={() => void remove()}>
                    {t("delete")}
                  </Button>
                ) : null
              }
            />
          }
          aside={<ProductAside form={form} categories={categories} libraries={libraries} />}
          asideClassName={productAsideClassName}
          actions={
            <>
              <UnsavedHint form={form} />
              <Link to="/products/$productId" params={{ productId: product.id }} className={buttonVariants({ variant: "outline" })}>
                {common("cancel")}
              </Link>
              <form.SubmitButton>{common("save")}</form.SubmitButton>
            </>
          }
        >
          <ProductFields form={form} libraries={libraries} rowErrors={variantErrors.rowErrors} onVariantsChange={variantErrors.recheck} slug={product.storefront?.slug} />
        </FormPage>
      </form.Root>
    </form.AppForm>
  )
}
