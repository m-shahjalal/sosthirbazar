import { TimePicker } from "../elements/time-picker";
import { useFieldContext } from "./context";
import { type FieldProps, FieldShell } from "./field-shell";

/** A time chosen from hours and minutes. The form value is "HH:mm" or null. */
export function TimeField({ step, ...shell }: FieldProps & { step?: 5 | 10 | 15 | 30 }) {
  const field = useFieldContext<string | null>();
  return (
    <FieldShell {...shell}>
      {({ id, onBlur, disabled, "aria-invalid": invalid, "aria-describedby": describedBy }) => (
        <TimePicker
          id={id}
          aria-labelledby={`${id}-label ${id}`}
          aria-invalid={invalid}
          {...(describedBy ? { "aria-describedby": describedBy } : {})}
          {...(step ? { step } : {})}
          disabled={disabled}
          value={field.state.value ?? null}
          onChange={(time) => {
            field.handleChange(time);
            onBlur();
          }}
        />
      )}
    </FieldShell>
  );
}
