import { useTranslations } from "@sosthirbazar/i18n";
import { useEffect, useRef, useState } from "react";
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

export interface AsyncSelectFieldProps extends FieldProps {
  /** Must stay the same between renders, for example by defining it outside the component. */
  loadOptions: (search: string, signal: AbortSignal) => Promise<readonly Option[]>;
  /** The option of the initial value, so its label is shown before loading. */
  initialOption?: Option | null;
  debounceMs?: number;
}

/** Dropdown that searches a data source as the person types. The form value is the option's value or null. */
export function AsyncSelectField({
  loadOptions,
  initialOption = null,
  debounceMs = 250,
  ...shell
}: AsyncSelectFieldProps) {
  const field = useFieldContext<string | null>();
  const t = useTranslations("form");
  const [chosen, setChosen] = useState<Option | null>(initialOption);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<readonly Option[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const first = useRef(true);

  useEffect(() => {
    if (!open) {
      first.current = true;
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    const timer = setTimeout(
      async () => {
        first.current = false;
        try {
          const found = await loadOptions(search, controller.signal);
          if (controller.signal.aborted) return;
          setOptions(found);
          setStatus("ready");
        } catch {
          if (!controller.signal.aborted) setStatus("failed");
        }
      },
      first.current ? 0 : debounceMs,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, search, loadOptions, debounceMs]);

  const value = field.state.value;
  // A reset or an outside change makes the remembered option outdated.
  const selected = value
    ? ([chosen, initialOption, ...options].find((option) => option?.value === value) ?? {
        value,
        label: value,
      })
    : null;
  const message =
    status === "loading" ? t("loading") : status === "failed" ? t("loadFailed") : t("noResults");

  return (
    <FieldShell {...shell}>
      {({ onBlur, name: _name, ...control }) => (
        <Combobox<Option>
          items={status === "ready" ? options : []}
          filter={null}
          value={selected}
          open={open}
          disabled={control.disabled}
          isItemEqualToValue={(a, b) => a.value === b.value}
          itemToStringLabel={(option) => option.label}
          onOpenChange={setOpen}
          onInputValueChange={(text, details) => {
            // Choosing an option also changes the input, which is not a search.
            setSearch(details.reason === "input-change" ? text : "");
          }}
          onValueChange={(option) => {
            setChosen(option);
            field.handleChange(option?.value ?? null);
          }}
        >
          <ComboboxInput {...control} placeholder={t("search")} showClear onBlur={onBlur} />
          <ComboboxContent>
            <ComboboxEmpty>{message}</ComboboxEmpty>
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
