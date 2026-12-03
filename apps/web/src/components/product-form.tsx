import { useTranslations } from "@sosthirbazar/i18n"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { FieldRow, useAppForm } from "@sosthirbazar/ui/form"
import type { ReactNode } from "react"
import { z } from "zod"

import type { Libraries } from "../lib/libraries"
import {
  type ImageItem,
  type OptionSelection,
  type RowErrors,
  type VariantRow,
  variantPayload,
} from "../lib/variants"
import { AttributesCard } from "./variants/attributes-card"
import { ImagesCard } from "./variants/images-card"
import { VariantsEditor } from "./variants/variants-editor"

export const productStatuses = ["active", "draft", "archived"] as const

export interface CategoryOption {
  id: string
  name: string
}

export interface ProductValues {
  name: string
  categoryId: string | null
  description: string
  status: string | null
  options: OptionSelection[]
  variants: VariantRow[]
  /** attribute id to value id */
  attributes: Record<string, string | null>
  images: ImageItem[]
}

const schema = z.object({
  name: z.string().trim().min(1, "required"),
  categoryId: z
    .string()
    .nullable()
    .refine((value) => value !== null, "required"),
  description: z.string(),
  status: z.string().nullable(),
  // Checked by the variants editor itself (see validateRows).
  options: z.custom<OptionSelection[]>(),
  variants: z.custom<VariantRow[]>(),
  attributes: z.custom<Record<string, string | null>>(),
  images: z.custom<ImageItem[]>(),
})

/** The body of POST and PUT /admin/products for the form's values. */
export function productPayload(values: ProductValues) {
  return {
    name: values.name.trim(),
    categoryId: values.categoryId ?? undefined,
    description: values.description.trim() || null,
    status: (values.status ?? "active") as (typeof productStatuses)[number],
    options: values.options.filter((option) => option.valueIds.length > 0),
    variants: values.variants.map(variantPayload),
    attributes: Object.entries(values.attributes).flatMap(([attributeId, valueId]) => (valueId ? [{ attributeId, valueId }] : [])),
    images: values.images.map((image) => ({ id: image.id, url: image.url, altText: image.altText, isPrimary: image.isPrimary })),
  }
}

/**
 * The product form: details, images, pricing or variants, attributes and status. The page supplies the layout
 * (header, aside, sticky actions) through `children`.
 */
export function useProductForm({
  defaultValues,
  onSubmit,
}: {
  defaultValues: ProductValues
  onSubmit: (values: ProductValues) => Promise<void>
}) {
  return useAppForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => onSubmit(value),
  })
}

export type ProductForm = ReturnType<typeof useProductForm>

export function ProductFields({
  form,
  categories,
  libraries,
  rowErrors,
}: {
  form: ProductForm
  categories: readonly CategoryOption[]
  libraries: Libraries
  rowErrors: RowErrors
}) {
  const t = useTranslations("admin.productForm")
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("details")}</CardTitle>
          <CardDescription>{t("detailsDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <form.AppField name="name">
            {(field) => <field.TextField label={t("name")} placeholder={t("namePlaceholder")} />}
          </form.AppField>
          <FieldRow>
            <form.AppField name="categoryId">
              {(field) => (
                <field.SelectField
                  label={t("category")}
                  options={categories.map((category) => ({ value: category.id, label: category.name }))}
                />
              )}
            </form.AppField>
          </FieldRow>
          <form.AppField name="description">
            {(field) => <field.TextareaField label={t("description")} optional />}
          </form.AppField>
        </CardContent>
      </Card>
      <form.Subscribe selector={(state) => state.values}>
        {({ options, variants, images, attributes }) => (
          <>
            <ImagesCard images={images} onChange={(next) => form.setFieldValue("images", next)} />
            <VariantsEditor
              value={{ options, variants }}
              onChange={(next) => {
                form.setFieldValue("options", next.options)
                form.setFieldValue("variants", next.variants)
              }}
              libraries={libraries}
              images={images}
              errors={rowErrors}
            />
            <AttributesCard attributes={libraries.attributes} value={attributes} onChange={(next) => form.setFieldValue("attributes", next)} />
          </>
        )}
      </form.Subscribe>
    </>
  )
}

/** The status card (aside). */
export function StatusCard({ form }: { form: ProductForm }): ReactNode {
  const t = useTranslations("admin.productForm")
  const statusLabel = useTranslations("admin.productStatus")
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("inventory")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form.AppField name="status">
          {(field) => (
            <field.SelectField
              label={t("status")}
              options={productStatuses.map((value) => ({ value, label: statusLabel(value) }))}
            />
          )}
        </form.AppField>
      </CardContent>
    </Card>
  )
}

/** "Unsaved changes" hint for the sticky action bar. */
export function UnsavedHint({ form }: { form: ProductForm }) {
  const t = useTranslations("admin.productForm")
  return (
    <form.Subscribe selector={(state) => !state.isDefaultValue}>
      {(changed) => (
        <span role="status" className={changed ? "me-auto text-sm text-muted-foreground" : "sr-only"}>
          {changed ? t("unsaved") : null}
        </span>
      )}
    </form.Subscribe>
  )
}
