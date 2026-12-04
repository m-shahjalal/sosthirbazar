import { useTranslations } from "@bagdad/i18n"
import { Field, FieldDescription, FieldError, FieldLabel } from "@bagdad/ui/elements/field"
import { type ReactNode, useId } from "react"

import type { RowErrors } from "../../lib/variants"

/** The message for a row error code, in the selected language. */
export function useRowErrorText() {
  const t = useTranslations("form.errors")
  const v = useTranslations("admin.variants.errors")
  const api = useTranslations("admin.apiErrors")
  return (code: NonNullable<RowErrors[string][keyof RowErrors[string]]>, field: string): string => {
    if (code === "taken") return field === "barcode" ? api("BARCODE_TAKEN") : api("SKU_TAKEN")
    if (code === "duplicate") return field === "barcode" ? v("barcode") : v("sku")
    if (code === "compareAt") return v("compareAt")
    if (code === "wholeNumber") return t("wholeNumber")
    if (code === "decimals") return t("decimals")
    if (code === "required" && field === "unitId") return v("unit")
    if (code === "positive" && field === "unitQuantity") return v("unitQuantity")
    return code === "required" ? t("required") : t("positive")
  }
}

/** A label, a control and its help or error text, for controls that are not bound to the TanStack form. */
export function LabeledField({
  label,
  description,
  error,
  optional,
  children,
  className,
}: {
  label: ReactNode
  description?: ReactNode
  error?: string | undefined
  optional?: boolean
  className?: string
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode
}) {
  const id = useId()
  const optionalText = useTranslations("form")("optional")
  const describedBy = [description && !error ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ")
  return (
    <div className={className ?? "grid gap-2"}>
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor={id}>
          {label}
          {optional ? <span className="text-muted-foreground"> ({optionalText})</span> : null}
        </FieldLabel>
        {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy || undefined })}
      </Field>
      {description && !error ? <FieldDescription id={`${id}-help`}>{description}</FieldDescription> : null}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  )
}
