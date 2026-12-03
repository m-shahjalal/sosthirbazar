import { useTranslations } from "@sosthirbazar/i18n"
import { buttonVariants } from "@sosthirbazar/ui/elements/button"
import { FormPage, FormPageSkeleton, PageContainer, PageHeader } from "@sosthirbazar/ui/layout"
import { toast } from "@sosthirbazar/ui/overlays"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"

import {
  type CategoryOption,
  ProductFields,
  productPayload,
  StatusCard,
  UnsavedHint,
  useProductForm,
} from "../components/product-form"
import { routerLink } from "../components/router-link"
import { LoadError } from "../components/shared"
import { ApiError, api } from "../lib/api"
import { useApiErrorText } from "../lib/api-error"
import { loadLibraries } from "../lib/libraries"
import { emptyRow, type RowErrors, validateRows } from "../lib/variants"

export const Route = createFileRoute("/products/new")({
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
  const [rowErrors, setRowErrors] = useState<RowErrors>({})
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
    },
    onSubmit: async (values) => {
      const problems = validateRows(values.variants)
      setRowErrors(problems)
      if (Object.keys(problems).length > 0) {
        toast.error(v("errors.form"))
        return
      }
      try {
        const created = await api.post<{ id: string }>("/admin/products", productPayload(values))
        toast.success(t("created", { name: values.name.trim() }))
        await navigate({ to: "/products/$productId", params: { productId: created.id } })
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

  return (
    <form.AppForm>
      <form.Root className="contents" summary={false}>
        <FormPage
          header={
            <PageHeader
              title={t("newTitle")}
              description={t("newDescription")}
              back={{ href: "/products", label: t("back") }}
              renderLink={routerLink}
            />
          }
          aside={<StatusCard form={form} />}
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
          <ProductFields form={form} categories={categories} libraries={libraries} rowErrors={rowErrors} />
        </FormPage>
      </form.Root>
    </form.AppForm>
  )
}
