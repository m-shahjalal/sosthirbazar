import { DatePicker } from "../elements/date-picker";
import { useFieldContext } from "./context";
import { type FieldProps, FieldShell } from "./field-shell";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Reads "yyyy-mm-dd" as a calendar day, without a time zone shift. */
export function fromIsoDate(value: string | null | undefined): Date | undefined {
  if (!value || !isoDate.test(value)) return undefined;
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 ? date : undefined;
}

export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A day chosen in a calendar. The form value is "yyyy-mm-dd" or null. */
export function DateField({ min, max, ...shell }: FieldProps & { min?: string; max?: string }) {
  const field = useFieldContext<string | null>();
  const from = fromIsoDate(min);
  const to = fromIsoDate(max);
  return (
    <FieldShell {...shell}>
      {({ id, onBlur, disabled, "aria-invalid": invalid, "aria-describedby": describedBy }) => (
        <DatePicker
          id={id}
          aria-labelledby={`${id}-label ${id}`}
          aria-invalid={invalid}
          {...(describedBy ? { "aria-describedby": describedBy } : {})}
          disabled={disabled}
          value={fromIsoDate(field.state.value)}
          {...(from ? { min: from } : {})}
          {...(to ? { max: to } : {})}
          onChange={(date) => {
            field.handleChange(date ? toIsoDate(date) : null);
            onBlur();
          }}
        />
      )}
    </FieldShell>
  );
}
