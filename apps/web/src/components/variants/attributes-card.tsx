import { useTranslations } from "@sosthirbazar/i18n"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card"
import { NativeSelect, NativeSelectOption } from "@sosthirbazar/ui/elements/native-select"
import { Link } from "@tanstack/react-router"

import { useLang } from "../../lib/format"
import { type LibraryEntry, libraryName, valueLabel } from "../../lib/variants"
import { LabeledField } from "./field"

/** One value per attribute. Attributes describe the product and feed storefront filters; they never create variants. */
export function AttributesCard({
  attributes,
  value,
  onChange,
}: {
  attributes: readonly LibraryEntry[]
  value: Record<string, string | null>
  onChange: (value: Record<string, string | null>) => void
}) {
  const t = useTranslations("admin.productForm")
  const lang = useLang()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("attributesTitle")}</CardTitle>
        <CardDescription>{t("attributesDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {attributes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("attributesEmpty")}{" "}
            <Link to="/settings/attributes" className="text-primary hover:underline">
              {t("attributesManage")}
            </Link>
          </p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {attributes.map((attribute) => (
              <LabeledField key={attribute.id} label={libraryName(attribute, lang)}>
                {(control) => (
                  <NativeSelect {...control} className="w-full" value={value[attribute.id] ?? ""} onChange={(event) => onChange({ ...value, [attribute.id]: event.target.value || null })}>
                    <NativeSelectOption value="">{t("attributeNone")}</NativeSelectOption>
                    {attribute.values.map((option) => (
                      <NativeSelectOption key={option.id} value={option.id}>
                        {valueLabel(option, lang)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )}
              </LabeledField>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
