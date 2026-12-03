import { useTranslations } from "@sosthirbazar/i18n"
import { Field, FieldError, FieldLabel } from "@sosthirbazar/ui/elements/field"
import { NativeSelect, NativeSelectOption } from "@sosthirbazar/ui/elements/native-select"
import { useId } from "react"

import { type ManualReason, manualReasons } from "../../lib/stock"

/** The required reason of a stock change. Starts empty so a person has to choose one. */
export function ReasonField({
  value,
  onChange,
  error,
  className,
}: {
  value: ManualReason | ""
  onChange: (value: ManualReason | "") => void
  error?: string | undefined
  className?: string
}) {
  const t = useTranslations("admin.inventory")
  const reasons = useTranslations("admin.productForm.reasons")
  const id = useId()
  return (
    <Field data-invalid={Boolean(error)} className={className}>
      <FieldLabel htmlFor={id}>{t("reason")}</FieldLabel>
      <NativeSelect
        id={id}
        className="w-full"
        required
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value as ManualReason | "")}
      >
        <NativeSelectOption value="" disabled>
          {t("reasonPlaceholder")}
        </NativeSelectOption>
        {manualReasons.map((reason) => (
          <NativeSelectOption key={reason} value={reason}>
            {reasons(reason)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  )
}

/** Text of a failed pre-check of one typed quantity. */
export function useProblemText() {
  const t = useTranslations("admin.inventory.problems")
  return (problem: "reason" | "number" | "sign" | "below_zero" | "unchanged", ctx: { reason: ManualReason | ""; onHand: number }) => {
    switch (problem) {
      case "reason":
        return t("reason")
      case "number":
        return t("number")
      case "sign":
        return ctx.reason === "received" ? t("received") : t("removed")
      case "below_zero":
        return ctx.reason === "count" ? t("countBelowZero") : t("belowZero", { count: ctx.onHand })
      case "unchanged":
        return t("unchanged")
    }
  }
}
