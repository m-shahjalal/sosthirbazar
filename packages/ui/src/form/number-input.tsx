import { type ComponentProps, useState } from "react";
import { Input } from "../elements/input";

const bangla = "০১২৩৪৫৬৭৮৯";

/** Returns null for an empty text and NaN for anything that is not a number. */
export function parseNumber(text: string): number | null {
  const latin = text.trim().replace(/[০-৯]/g, (digit) => String(bangla.indexOf(digit)));
  if (latin === "") return null;
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(latin) ? Number(latin) : Number.NaN;
}

/**
 * A number box that is not tied to a form: it keeps what was typed (so "1." stays editable, and Bangla digits
 * work) and reports a number, or null when empty. A text that is no number reports NaN.
 */
export function NumberInput({
  value,
  onValueChange,
  decimal = true,
  ...props
}: Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode"> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  decimal?: boolean;
}) {
  const [typed, setTyped] = useState("");
  // A reset or an outside change makes the typed text outdated.
  const text = Object.is(parseNumber(typed), value) ? typed : value === null ? "" : String(value);
  return (
    <Input
      {...props}
      inputMode={decimal ? "decimal" : "numeric"}
      autoComplete="off"
      value={text}
      onChange={(event) => {
        setTyped(event.target.value);
        onValueChange(parseNumber(event.target.value));
      }}
    />
  );
}
