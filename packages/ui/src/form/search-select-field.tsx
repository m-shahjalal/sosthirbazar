import { useTranslations } from "@sosthirbazar/i18n";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../elements/combobox";
import { useFieldContext } from "./context";
import { type FieldProps, FieldShell } from "./field-shell";
import type { Option } from "./fields";

/** Dropdown whose options are filtered as the person types. The form value is a value or null. */
export function SearchSelectField({
  options,
  ...shell
}: FieldProps & { options: readonly Option[] }) {
  const field = useFieldContext<string | null>();
  const t = useTranslations("form");
  const selected = options.find((option) => option.value === field.state.value) ?? null;
  return (
    <FieldShell {...shell}>
      {({ onBlur, name: _name, ...control }) => (
        <Combobox<Option>
          items={options}
          value={selected}
          disabled={control.disabled}
          isItemEqualToValue={(a, b) => a.value === b.value}
          itemToStringLabel={(option) => option.label}
          onValueChange={(option) => field.handleChange(option?.value ?? null)}
        >
          <ComboboxInput {...control} placeholder={t("search")} showClear onBlur={onBlur} />
          <ComboboxContent>
            <ComboboxEmpty>{t("noResults")}</ComboboxEmpty>
            <ComboboxList>
              {(option: Option) => (
                <ComboboxItem key={option.value} value={option} disabled={option.disabled ?? false}>
                  {option.label}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      )}
    </FieldShell>
  );
}
