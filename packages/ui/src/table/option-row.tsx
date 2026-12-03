import { useFormatter } from "@sosthirbazar/i18n";
import { useId } from "react";
import { Checkbox } from "../elements/checkbox";
import { RadioGroupItem } from "../elements/radio-group";

const rowClass =
  "flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-muted";

function Count({ count }: { count: number | undefined }) {
  const format = useFormatter();
  return count === undefined ? null : (
    <span className="text-xs text-muted-foreground">{format.number(count)}</span>
  );
}

/** A labelled checkbox line, used by the filter and column menus. */
export function CheckboxRow({
  label,
  count,
  checked,
  onCheckedChange,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={rowClass}>
      <Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Count count={count} />
    </label>
  );
}

/** A labelled radio line; place inside a RadioGroup. */
export function RadioRow({
  label,
  count,
  value,
}: {
  label: string;
  count?: number;
  value: string;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={rowClass}>
      <RadioGroupItem id={id} value={value} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Count count={count} />
    </label>
  );
}
