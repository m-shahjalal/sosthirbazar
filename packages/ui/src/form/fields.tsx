import { useTranslations } from "@bagdad/i18n";
import { type ReactNode, } from "react";
import { Checkbox } from "../elements/checkbox";
import { Input } from "../elements/input";
import { Label } from "../elements/label";
import { RadioGroup, RadioGroupItem } from "../elements/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../elements/select";
import { Switch } from "../elements/switch";
import { Textarea } from "../elements/textarea";
import { useFieldContext } from "./context";
import { type FieldProps, FieldShell } from "./field-shell";
import { NumberInput } from "./number-input";

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

export function TextField({
  type = "text",
  autoComplete,
  placeholder,
  ...shell
}: FieldProps & {
  // No "date" or "time": dates use DateField and times use TimeField, which show pickers.
  type?: "text" | "email" | "password" | "search" | "tel" | "url";
  autoComplete?: string;
  placeholder?: string;
}) {
  const field = useFieldContext<string>();
  return (
    <FieldShell {...shell}>
      {(control) => (
        <Input
          {...control}
          type={type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={field.state.value ?? ""}
          onChange={(event) => field.handleChange(event.target.value)}
        />
      )}
    </FieldShell>
  );
}

export function TextareaField({ rows = 4, placeholder, ...shell }: FieldProps & { rows?: number; placeholder?: string }) {
  const field = useFieldContext<string>();
  return (
    <FieldShell {...shell}>
      {(control) => (
        <Textarea
          {...control}
          rows={rows}
          placeholder={placeholder}
          value={field.state.value ?? ""}
          onChange={(event) => field.handleChange(event.target.value)}
        />
      )}
    </FieldShell>
  );
}

export { parseNumber } from "./number-input";

/** Keeps what was typed, so "1." stays editable. The form value is a number or null. */
export function NumberField({ decimal = true, ...shell }: FieldProps & { decimal?: boolean }) {
  const field = useFieldContext<number | null>();
  return (
    <FieldShell {...shell}>
      {(control) => (
        <NumberInput
          {...control}
          decimal={decimal}
          value={field.state.value ?? null}
          onValueChange={(value) => field.handleChange(value)}
        />
      )}
    </FieldShell>
  );
}

export function SelectField({
  options,
  placeholder,
  ...shell
}: FieldProps & { options: readonly Option[]; placeholder?: string }) {
  const field = useFieldContext<string | null>();
  const t = useTranslations("form");
  return (
    <FieldShell {...shell}>
      {({ name: _name, onBlur, ...control }) => (
        <Select
          items={options}
          value={field.state.value || null}
          disabled={control.disabled}
          onValueChange={(value) => field.handleChange(value)}
          onOpenChange={(open) => {
            if (!open) onBlur();
          }}
        >
          <SelectTrigger {...control} aria-labelledby={`${control.id}-label ${control.id}`}>
            <SelectValue placeholder={placeholder ?? t("choose")} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                disabled={option.disabled ?? false}
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FieldShell>
  );
}

export function CheckboxField(props: FieldProps) {
  const field = useFieldContext<boolean>();
  return (
    <FieldShell {...props} orientation="horizontal">
      {({ name: _name, ...control }) => (
        <Checkbox
          {...control}
          aria-labelledby={`${control.id}-label`}
          checked={field.state.value ?? false}
          onCheckedChange={(checked) => field.handleChange(checked)}
        />
      )}
    </FieldShell>
  );
}

export function SwitchField(props: FieldProps) {
  const field = useFieldContext<boolean>();
  return (
    <FieldShell {...props} orientation="horizontal">
      {({ name: _name, ...control }) => (
        <Switch
          {...control}
          aria-labelledby={`${control.id}-label`}
          checked={field.state.value ?? false}
          onCheckedChange={(checked) => field.handleChange(checked)}
        />
      )}
    </FieldShell>
  );
}

export function RadioField({ options, ...shell }: FieldProps & { options: readonly Option[] }) {
  const field = useFieldContext<string | null>();
  return (
    <FieldShell {...shell} group>
      {({ name: _name, ...control }) => (
        <RadioGroup
          {...control}
          aria-labelledby={`${control.id}-label`}
          value={field.state.value ?? ""}
          onValueChange={(value) => {
            if (typeof value === "string") field.handleChange(value);
          }}
        >
          {options.map((option) => (
            <div key={option.value} className="flex items-center gap-2">
              <RadioGroupItem
                id={`${control.id}-${option.value}`}
                value={option.value}
                disabled={option.disabled ?? false}
              />
              <Label htmlFor={`${control.id}-${option.value}`}>{option.label}</Label>
            </div>
          ))}
        </RadioGroup>
      )}
    </FieldShell>
  );
}

export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 sm:grid-cols-2">{children}</div>;
}
