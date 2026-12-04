import { useTranslations } from "@bagdad/i18n"
import { Input } from "@bagdad/ui/elements/input"
import { NativeSelect, NativeSelectOption } from "@bagdad/ui/elements/native-select"
import { Switch } from "@bagdad/ui/elements/switch"
import { FieldRow, NumberInput } from "@bagdad/ui/form"
import { useId } from "react"

import { useFormat, useLang } from "../../lib/format"
import { type ImageItem, type RowErrors, type UnitEntry, unitName, type VariantRow } from "../../lib/variants"
import { LabeledField, useRowErrorText } from "./field"

export type RowPatch = (patch: Partial<VariantRow>) => void

/** All the fields of one variant, in a grid. Used for the default variant and inside an expanded table row. */
export function VariantFields({
  row,
  onChange,
  units,
  images,
  errors,
}: {
  row: VariantRow
  onChange: RowPatch
  units: readonly UnitEntry[]
  images: readonly ImageItem[]
  errors: RowErrors[string] | undefined
}) {
  const t = useTranslations("admin.variants")
  const lang = useLang()
  const format = useFormat()
  const text = useRowErrorText()
  const say = (field: keyof NonNullable<typeof errors>) => (errors?.[field] ? text(errors[field], field) : undefined)
  const statusId = useId()
  return (
    <div className="grid gap-6">
      <FieldRow>
        <LabeledField label={t("price")} error={say("price")}>
          {(control) => <NumberInput {...control} data-field="price" value={row.price} onValueChange={(price) => onChange({ price })} />}
        </LabeledField>
        <LabeledField label={t("compareAt")} description={t("compareAtDescription")} error={say("compareAtPrice")} optional>
          {(control) => <NumberInput {...control} value={row.compareAtPrice} onValueChange={(compareAtPrice) => onChange({ compareAtPrice })} />}
        </LabeledField>
      </FieldRow>
      <FieldRow>
        <LabeledField label={t("cost")} error={say("costPrice")} optional>
          {(control) => <NumberInput {...control} value={row.costPrice} onValueChange={(costPrice) => onChange({ costPrice })} />}
        </LabeledField>
        <LabeledField label={row.id ? t("stock") : t("openingStock")} description={row.id ? t("stockLocked") : undefined} error={say("stockQuantity")}>
          {(control) =>
            row.id ? (
              <Input {...control} data-field="stock" readOnly value={format.number(row.stockQuantity ?? 0)} className="tabular-nums" />
            ) : (
              <NumberInput {...control} data-field="stock" decimal={false} value={row.stockQuantity} onValueChange={(stockQuantity) => onChange({ stockQuantity })} />
            )
          }
        </LabeledField>
      </FieldRow>
      <FieldRow>
        <LabeledField label={t("lowStockThreshold")} description={t("lowStockThresholdDescription")} error={say("lowStockThreshold")}>
          {(control) => <NumberInput {...control} decimal={false} value={row.lowStockThreshold} onValueChange={(lowStockThreshold) => onChange({ lowStockThreshold })} />}
        </LabeledField>
      </FieldRow>
      <FieldRow>
        <LabeledField label={t("unitQuantity")} description={t("unitQuantityDescription")} error={say("unitQuantity")}>
          {(control) => <NumberInput {...control} value={row.unitQuantity} onValueChange={(unitQuantity) => onChange({ unitQuantity })} />}
        </LabeledField>
        <LabeledField label={t("unit")} error={say("unitId")}>
          {(control) => (
            <NativeSelect {...control} className="w-full" value={row.unitId ?? ""} onChange={(event) => onChange({ unitId: event.target.value || null })}>
              <NativeSelectOption value="" disabled>
                {"-"}
              </NativeSelectOption>
              {units.map((unit) => (
                <NativeSelectOption key={unit.id} value={unit.id} disabled={unit.status === "inactive" && unit.id !== row.unitId}>
                  {unit.status === "inactive" ? t("unitInactive", { name: unitName(unit, lang) }) : unitName(unit, lang)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </LabeledField>
      </FieldRow>
      <FieldRow>
        <LabeledField label={t("sku")} description={t("skuDescription")} error={say("sku")} optional>
          {(control) => <Input {...control} value={row.sku} autoComplete="off" onChange={(event) => onChange({ sku: event.target.value })} />}
        </LabeledField>
        <LabeledField label={t("barcode")} description={t("barcodeDescription")} error={say("barcode")} optional>
          {(control) => <Input {...control} value={row.barcode} autoComplete="off" inputMode="numeric" onChange={(event) => onChange({ barcode: event.target.value })} />}
        </LabeledField>
      </FieldRow>
      <FieldRow>
        {images.length > 0 ? (
          <LabeledField label={t("image")}>
            {(control) => (
              <NativeSelect {...control} className="w-full" value={row.imageId ?? ""} onChange={(event) => onChange({ imageId: event.target.value || null })}>
                <NativeSelectOption value="">{t("imageDefault")}</NativeSelectOption>
                {images.map((image, index) => (
                  <NativeSelectOption key={image.id} value={image.id}>
                    {t("imageOption", { number: format.number(index + 1) })}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </LabeledField>
        ) : null}
        {row.id ? (
          <LabeledField label={t("status")}>
            {(control) => (
              <NativeSelect {...control} id={statusId} className="w-full" value={row.status} onChange={(event) => onChange({ status: event.target.value as VariantRow["status"] })}>
                <NativeSelectOption value="active">{t("statuses.active")}</NativeSelectOption>
                <NativeSelectOption value="archived">{t("statuses.archived")}</NativeSelectOption>
              </NativeSelect>
            )}
          </LabeledField>
        ) : null}
      </FieldRow>
      <div className="grid gap-4">
        <ToggleRow label={t("approximateWeight")} description={t("approximateWeightDescription")} checked={row.approximateWeight} onChange={(approximateWeight) => onChange({ approximateWeight })} />
        <ToggleRow label={t("continueSelling")} description={t("continueSellingDescription")} checked={row.continueSelling} onChange={(continueSelling) => onChange({ continueSelling })} />
      </div>
    </div>
  )
}

function ToggleRow({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-start gap-3">
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={`${id}-help`} />
      <div className="grid gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  )
}
