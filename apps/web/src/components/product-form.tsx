import { useTranslations } from "@bagdad/i18n"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bagdad/ui/elements/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@bagdad/ui/elements/collapsible"
import { useAppForm } from "@bagdad/ui/form"
import { toast } from "@bagdad/ui/overlays"
import { ChevronDownIcon, CircleCheckIcon, CircleIcon, ImageIcon, TriangleAlertIcon } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { z } from "zod"

import type { Libraries } from "../lib/libraries"
import {
  type ImageItem,
  type OptionSelection,
  type RowErrors,
  type VariantRow,
  unitName,
  validateRows,
  variantPayload,
} from "../lib/variants"
import { mediaUrl } from "../lib/api"
import { useFormat, useLang } from "../lib/format"
import { type ChecklistKey, cardPreview, missingImageWarning, productChecklist } from "../lib/product-checklist"
import { storefrontProductUrl } from "./product-details/seo-tab"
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
  /** Search engine listing; empty means the storefront falls back to the name and description. */
  seoTitle: string
  seoDescription: string
  seoKeywords: string
}

/** Google shows about this much of a title and a description before cutting it off. */
export const seoTitleLimit = 60
export const seoDescriptionLimit = 160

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
  seoTitle: z.string().max(200),
  seoDescription: z.string().max(500),
  seoKeywords: z.string().max(500),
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
    storefront: {
      seoTitle: values.seoTitle.trim() || null,
      seoDescription: values.seoDescription.trim() || null,
      seoKeywords: values.seoKeywords.trim() || null,
    },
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
  // A second click or Enter while a save is in flight must not create a second product.
  const inFlight = useRef(false)
  return useAppForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      if (inFlight.current) return
      inFlight.current = true
      try {
        await onSubmit(value)
      } finally {
        inFlight.current = false
      }
    },
  })
}

/**
 * Variant row errors of a product form. `report` shows them (and the "fix the marked variants" toast, only for these
 * errors); they clear by themselves as soon as the rows are valid again, and the toast goes with them or when the
 * page is left.
 */
export function useRowErrors(message: string) {
  const [rowErrors, setRowErrors] = useState<RowErrors>({})
  const toastId = useRef<string | null>(null)
  const dismiss = () => {
    if (toastId.current) toast.dismiss(toastId.current)
    toastId.current = null
  }
  useEffect(() => dismiss, [])
  return {
    rowErrors,
    setRowErrors,
    /** Call when the rows change: marked rows are re-checked and unmark themselves once valid. */
    recheck(variants: VariantRow[]) {
      if (Object.keys(rowErrors).length === 0) return
      const next = validateRows(variants)
      setRowErrors(next)
      if (Object.keys(next).length === 0) dismiss()
    },
    /** Returns true when there are variant problems (and the form must not be sent). */
    report(problems: RowErrors) {
      setRowErrors(problems)
      if (Object.keys(problems).length === 0) return false
      dismiss()
      toastId.current = toast.error(message)
      return true
    },
  }
}

export type ProductForm = ReturnType<typeof useProductForm>

export function ProductFields({
  form,
  libraries,
  rowErrors,
  onVariantsChange,
  slug,
}: {
  form: ProductForm
  libraries: Libraries
  rowErrors: RowErrors
  onVariantsChange?: (variants: VariantRow[]) => void
  /** The storefront slug of an existing product, for the search preview. */
  slug?: string | undefined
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
          <form.AppField name="description">
            {(field) => <field.TextareaField label={t("description")} optional />}
          </form.AppField>
        </CardContent>
      </Card>
      <form.Subscribe selector={(state) => state.values}>
        {({ options, variants, images, attributes }) => (
          <>
            <div id="product-images">
              <ImagesCard images={images} onChange={(next) => form.setFieldValue("images", next)} />
            </div>
            <VariantsEditor
              value={{ options, variants }}
              onChange={(next) => {
                form.setFieldValue("options", next.options)
                form.setFieldValue("variants", next.variants)
                onVariantsChange?.(next.variants)
              }}
              libraries={libraries}
              images={images}
              errors={rowErrors}
            />
            <AttributesCard attributes={libraries.attributes} value={attributes} onChange={(next) => form.setFieldValue("attributes", next)} />
          </>
        )}
      </form.Subscribe>
      <SeoCard form={form} slug={slug} />
    </>
  )
}

const openSeoEvent = "product-form:open-seo"

function focusField(selector: string) {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) return
  element.scrollIntoView({ block: "center", behavior: "smooth" })
  element.focus({ preventScroll: true })
}

/** Collapsible search engine section. Opens by itself when the page is opened at `#seo` or when something is set. */
function SeoCard({ form, slug }: { form: ProductForm; slug: string | undefined }) {
  const t = useTranslations("admin.productForm")
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(() => {
    const { seoTitle, seoDescription, seoKeywords } = form.state.values
    return Boolean(seoTitle || seoDescription || seoKeywords) || (typeof window !== "undefined" && window.location.hash === "#seo")
  })
  useEffect(() => {
    if (window.location.hash === "#seo") ref.current?.scrollIntoView({ block: "start" })
    // The checklist asks for the section to be opened and its first field focused.
    const reveal = () => {
      setOpen(true)
      requestAnimationFrame(() => focusField('input[name="seoTitle"]'))
    }
    window.addEventListener(openSeoEvent, reveal)
    return () => window.removeEventListener(openSeoEvent, reveal)
  }, [])
  const counter = (count: number, max: number) => <span className={count > max ? "text-destructive" : undefined}>{t("seoCounter", { count, max })}</span>
  return (
    <Card id="seo" ref={ref} className="scroll-mt-20">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CardHeader>
          <CollapsibleTrigger className="flex w-full items-start justify-between gap-3 text-start">
            <span className="grid gap-1">
              <CardTitle>{t("seoTitle")}</CardTitle>
              <CardDescription>{t("seoDescription")}</CardDescription>
            </span>
            <ChevronDownIcon aria-hidden="true" className={`mt-1 size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="grid gap-6 pt-6">
            <form.Subscribe selector={(state) => state.values}>
              {({ name, description, seoTitle, seoDescription }) => {
                const title = seoTitle.trim() || name.trim()
                const text = seoDescription.trim() || description.trim()
                return (
                  <>
                    <form.AppField name="seoTitle">
                      {(field) => (
                        <field.TextField
                          label={t("seoMetaTitle")}
                          placeholder={name.trim()}
                          description={counter(field.state.value.length, seoTitleLimit)}
                          optional
                        />
                      )}
                    </form.AppField>
                    <form.AppField name="seoDescription">
                      {(field) => (
                        <field.TextareaField
                          label={t("seoMetaDescription")}
                          rows={3}
                          placeholder={description.trim()}
                          description={counter(field.state.value.length, seoDescriptionLimit)}
                          optional
                        />
                      )}
                    </form.AppField>
                    <form.AppField name="seoKeywords">
                      {(field) => <field.TextField label={t("seoKeywords")} description={t("seoKeywordsHelp")} optional />}
                    </form.AppField>
                    <div className="grid gap-2">
                      <span className="text-sm font-medium">{t("seoPreview")}</span>
                      <div className="min-w-0 rounded-lg border bg-background p-4">
                        <div className="truncate text-xs text-muted-foreground">{slug ? storefrontProductUrl(slug) : t("seoPreviewUrlPending")}</div>
                        <div className="mt-1 line-clamp-2 text-lg leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{title || t("namePlaceholder")}</div>
                        <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">{text || t("seoNoDescription")}</div>
                      </div>
                    </div>
                  </>
                )
              }}
            </form.Subscribe>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}

/** The aside of the product form: status, organization, a live storefront card and the pre-publish checklist. */
export function ProductAside({ form, categories, libraries }: { form: ProductForm; categories: readonly CategoryOption[]; libraries: Libraries }) {
  return (
    <>
      <StatusCard form={form} />
      <OrganizationCard form={form} categories={categories} />
      <PreviewCard form={form} libraries={libraries} />
      <ChecklistCard form={form} />
    </>
  )
}

/** Classes for the aside: status first on small screens, sticky next to the long form on large ones. */
export const productAsideClassName = "max-lg:order-first lg:sticky lg:top-4 lg:max-h-[calc(100svh-7rem)] lg:self-start lg:overflow-y-auto"

function OrganizationCard({ form, categories }: { form: ProductForm; categories: readonly CategoryOption[] }) {
  const t = useTranslations("admin.productForm")
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("orgTitle")}</CardTitle>
      </CardHeader>
      <CardContent id="product-category">
        <form.AppField name="categoryId">
          {(field) => <field.SelectField label={t("category")} options={categories.map((category) => ({ value: category.id, label: category.name }))} />}
        </form.AppField>
      </CardContent>
    </Card>
  )
}

/** A read-only replica of the storefront product card, driven by the form values. */
function PreviewCard({ form, libraries }: { form: ProductForm; libraries: Libraries }) {
  const t = useTranslations("admin.productForm")
  const format = useFormat()
  const lang = useLang()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("previewTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form.Subscribe selector={(state) => state.values}>
          {({ name, images, variants }) => {
            const card = cardPreview(variants)
            const image = mediaUrl((images.find((item) => item.isPrimary) ?? images[0])?.url)
            const unit = libraries.units.find((entry) => entry.id === card.unitId)
            const priceText = card.price === null ? "৳-" : format.money(card.price)
            return (
              <article aria-hidden="true" className="mx-auto flex w-full max-w-60 flex-col rounded-2xl border bg-background p-3.5">
                <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-xl bg-muted">
                  {card.discountPercent ? (
                    <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-destructive px-2 py-0.5 text-[11px] font-bold text-white">
                      {t("previewOff", { percent: card.discountPercent })}
                    </span>
                  ) : null}
                  {image ? <img src={image} alt="" className="size-full object-cover" /> : <ImageIcon className="size-10 text-muted-foreground" />}
                </div>
                <h3 className={`mt-3 line-clamp-2 min-h-10 text-[15px] leading-5 font-bold ${name.trim() ? "" : "text-muted-foreground"}`}>{name.trim() || t("namePlaceholder")}</h3>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 border-t pt-3">
                  <span className="text-base font-bold">{card.hasVariants ? t("previewFrom", { price: priceText }) : priceText}</span>
                  {!card.hasVariants && card.compareAt !== null ? <span className="text-xs text-muted-foreground line-through">{format.money(card.compareAt)}</span> : null}
                  {!card.hasVariants && unit && card.unitQuantity ? (
                    <span className="text-xs text-muted-foreground">
                      {format.number(card.unitQuantity)} {unitName(unit, lang)}
                    </span>
                  ) : null}
                </div>
              </article>
            )
          }}
        </form.Subscribe>
      </CardContent>
    </Card>
  )
}

const checklistTargets: Record<ChecklistKey, () => void> = {
  name: () => focusField('input[name="name"]'),
  price: () => focusField('[data-field="price"]'),
  image: () => focusField("#product-images button"),
  category: () => focusField("#product-category [role=combobox]"),
  stock: () => focusField('[data-field="stock"]'),
  seo: () => window.dispatchEvent(new Event(openSeoEvent)),
}

function ChecklistCard({ form }: { form: ProductForm }) {
  const t = useTranslations("admin.productForm")
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("checklistTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <form.Subscribe selector={(state) => state.values}>
          {(values) => (
            <>
              <ul className="grid gap-1">
                {productChecklist(values).map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      disabled={item.done}
                      onClick={checklistTargets[item.key]}
                      className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-start text-sm enabled:hover:bg-muted"
                    >
                      {item.done ? <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0 text-primary" /> : <CircleIcon aria-hidden="true" className={`size-4 shrink-0 ${item.soft ? "text-muted-foreground/60" : "text-muted-foreground"}`} />}
                      <span className={item.done || item.soft ? "text-muted-foreground" : "font-medium"}>{t(`check${item.key[0]?.toUpperCase()}${item.key.slice(1)}` as "checkName")}</span>
                      <span className="sr-only">{item.done ? t("checkDone") : t("checkTodo")}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {missingImageWarning(values) ? (
                <p role="status" className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  {t("imageWarning")}
                </p>
              ) : null}
            </>
          )}
        </form.Subscribe>
      </CardContent>
    </Card>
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
