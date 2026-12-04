import { useTranslations } from "@bagdad/i18n"
import { buttonVariants } from "@bagdad/ui/elements/button"
import { FormPage, FormPageSkeleton, PageContainer, PageHeader } from "@bagdad/ui/layout"
import { toast } from "@bagdad/ui/overlays"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"

import {
  type CategoryOption,
  ProductFields,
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
import { emptyRow, validateRows } from "../lib/variants"

export const Route = createFileRoute("/products/new")({
  staticData: { crumbs: [{ section: "catalog", label: "admin.nav.products", to: "/products" }, { label: "admin.productForm.newTitle" }] },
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
  component: NewProductPage,
})

function NewProductPage() {
  const t = useTranslations("admin.productForm")
  const v = useTranslations("admin.variants")
  const common = useTranslations("admin.common")
  const errorText = useApiErrorText()
  const { categories, libraries } = Route.useLoaderData()
  const navigate = useNavigate()
  const defaultUnit = libraries.units.find((unit) => unit.code === "kg" && unit.status === "active") ?? libraries.units.find((unit) => unit.status === "active")
  const form = useProductForm({
    defaultValues: {
      name: "",
      categoryId: categories[0]?.id ?? null,
      description: "",
      status: "active",
      options: [],
      variants: [emptyRow(defaultUnit?.id ?? null)],
      attributes: {},
      images: [],
      seoTitle: "",
      seoDescription: "",
      seoKeywords: "",
    },
    onSubmit: async (values) => {
      if (variantErrors.report(validateRows(values.variants))) return
      try {
        const created = await api.post<{ id: string }>("/admin/products", productPayload(values))
        toast.success(t("created", { name: values.name.trim() }))
        await navigate({ to: "/products/$productId", params: { productId: created.id } })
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

  return (
    <form.AppForm>
      <UnsavedGuard form={form} />
      <form.Root className="contents" summary={false}>
        <FormPage
          header={
            <PageHeader
              title={t("newTitle")}
              description={t("newDescription")}
            />
          }
          aside={<ProductAside form={form} categories={categories} libraries={libraries} />}
          asideClassName={productAsideClassName}
          actions={
            <>
              <UnsavedHint form={form} />
              <Link to="/products" className={buttonVariants({ variant: "outline" })}>
                {common("cancel")}
              </Link>
              <form.SubmitButton>{t("create")}</form.SubmitButton>
            </>
          }
        >
          <ProductFields form={form} libraries={libraries} rowErrors={variantErrors.rowErrors} onVariantsChange={variantErrors.recheck} />
        </FormPage>
      </form.Root>
    </form.AppForm>
  )
}
