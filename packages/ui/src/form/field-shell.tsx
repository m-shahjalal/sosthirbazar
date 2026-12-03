import { useTranslations } from "@sosthirbazar/i18n";
import { type ReactNode, useId } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "../elements/field";
import { useFieldContext } from "./context";

export interface FieldProps {
  label: ReactNode;
  description?: ReactNode;
  optional?: boolean;
  disabled?: boolean;
}

export interface ControlProps {
  id: string;
  name: string;
  disabled: boolean;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
  onBlur: () => void;
}

/** A message may be a key of `form.errors`, which is translated, or a ready text. */
export function useErrorText() {
  const t = useTranslations("form");
  return (error: unknown): string => {
    const text =
      typeof error === "string"
        ? error
        : typeof error === "object" && error !== null && "message" in error
          ? String(error.message)
          : "";
    switch (text) {
      case "":
        return t("invalid");
      case "required":
      case "email":
      case "number":
      case "positive":
      case "wholeNumber":
      case "decimals":
      case "uploadPending":
        return t(`errors.${text}`);
      default:
        return text;
    }
  };
}

export function useFieldControl(props: Pick<FieldProps, "description" | "disabled">) {
  const field = useFieldContext<unknown>();
  const id = useId();
  const errorText = useErrorText();
  const { meta } = field.state;
  const invalid = meta.isTouched && !meta.isValid;
  const errors = invalid ? [...new Set(meta.errors.flat().map(errorText))] : [];
  const describedBy = [props.description ? `${id}-help` : "", invalid ? `${id}-error` : ""]
    .filter(Boolean)
    .join(" ");
  const control: ControlProps = {
    id,
    name: field.name,
    disabled: props.disabled ?? false,
    "aria-invalid": invalid,
    "aria-describedby": describedBy || undefined,
    onBlur: field.handleBlur,
  };
  return { control, errors, invalid };
}

/** Label, control, help and errors of one field. */
export function FieldShell({
  label,
  description,
  optional,
  disabled,
  orientation = "vertical",
  group = false,
  children,
}: FieldProps & {
  orientation?: "vertical" | "horizontal";
  /** For several controls that share the label, such as radio buttons. */
  group?: boolean;
  children: (control: ControlProps) => ReactNode;
}) {
  const t = useTranslations("form");
  const { control, errors, invalid } = useFieldControl({
    description,
    disabled: disabled ?? false,
  });
  const text = (
    <>
      {label}
      {optional ? <span className="text-muted-foreground"> ({t("optional")})</span> : null}
    </>
  );
  const title = group ? (
    <span id={`${control.id}-label`} className="font-medium text-sm">
      {text}
    </span>
  ) : (
    <FieldLabel id={`${control.id}-label`} htmlFor={control.id}>
      {text}
    </FieldLabel>
  );
  const help = description ? (
    <FieldDescription id={`${control.id}-help`}>{description}</FieldDescription>
  ) : null;
  const error = invalid ? <FieldError id={`${control.id}-error`}>{errors.join(" ")}</FieldError> : null;
  if (orientation === "horizontal") {
    // A switch or checkbox sits beside its label, and the help text lines up under the label.
    return (
      <Field orientation="horizontal" data-invalid={invalid} data-disabled={disabled} className="items-start">
        {children(control)}
        <div className="grid gap-1">
          {title}
          {help}
          {error}
        </div>
      </Field>
    );
  }
  return (
    <div className="grid gap-2">
      <Field orientation={orientation} data-invalid={invalid} data-disabled={disabled}>
        {title}
        {children(control)}
      </Field>
      {help}
      {error}
    </div>
  );
}
