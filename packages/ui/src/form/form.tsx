import { useTranslations } from "@bagdad/i18n";
import { createFormHook, useStore } from "@tanstack/react-form";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../elements/button";
import { Spinner } from "../elements/spinner";
import { AsyncSelectField } from "./async-select-field";
import { fieldContext, formContext, useFieldContext, useFormContext } from "./context";
import { DateField } from "./date-field";
import {
  CheckboxField,
  NumberField,
  RadioField,
  SelectField,
  SwitchField,
  TextareaField,
  TextField,
} from "./fields";
import { SearchSelectField } from "./search-select-field";
import { TimeField } from "./time-field";
import { UploadField } from "./upload-field";

function focusFirstInvalid(root: HTMLElement | null) {
  const target = root?.querySelector<HTMLElement>(
    '[aria-invalid="true"]:not([role="radiogroup"]), [aria-invalid="true"] [role="radio"]',
  );
  target?.focus();
}

/** The form element. Submits, reports a failed save and moves focus to the first error. */
function Root({
  children,
  className,
  summary = true,
}: {
  children: ReactNode;
  className?: string;
  /** Show the "please correct the marked fields" line above the fields. Off when the page reports errors itself. */
  summary?: boolean;
}) {
  const form = useFormContext();
  const t = useTranslations("form");
  const root = useRef<HTMLFormElement>(null);
  const [problem, setProblem] = useState<"" | "hasErrors" | "submitFailed">("");
  return (
    <form
      ref={root}
      noValidate
      className={className ?? "grid gap-6"}
      onSubmit={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        setProblem("");
        try {
          await form.handleSubmit();
        } catch {
          setProblem("submitFailed");
          return;
        }
        if (!form.state.isValid) {
          setProblem("hasErrors");
          // Error marks appear after the next paint.
          requestAnimationFrame(() => focusFirstInvalid(root.current));
        }
      }}
    >
      {summary ? (
        <div role="alert" className="text-destructive text-sm empty:hidden">
          {problem ? t(problem) : null}
        </div>
      ) : null}
      {children}
    </form>
  );
}

function SubmitButton({ children }: { children?: ReactNode }) {
  const form = useFormContext();
  const t = useTranslations("form");
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(busy) => (
        <Button
          type="submit"
          aria-disabled={busy}
          onClick={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          {busy ? <Spinner aria-hidden aria-label={undefined} role="presentation" /> : null}
          {busy ? t("submitting") : (children ?? t("submit"))}
        </Button>
      )}
    </form.Subscribe>
  );
}

function ResetButton({ children }: { children?: ReactNode }) {
  const form = useFormContext();
  const t = useTranslations("form");
  return (
    <form.Subscribe selector={(state) => state.isDefaultValue || state.isSubmitting}>
      {(disabled) => (
        <Button type="button" variant="outline" disabled={disabled} onClick={() => form.reset()}>
          {children ?? t("reset")}
        </Button>
      )}
    </form.Subscribe>
  );
}

/** Tells an overlay or a page when the form has unsaved changes. */
function DirtyObserver({ onChange }: { onChange: (dirty: boolean) => void }) {
  const form = useFormContext();
  const values = useStore(form.store, (state) => state.values);
  const changed = useStore(form.store, (state) => !state.isDefaultValue);
  const submitted = useStore(form.store, (state) => state.isSubmitted);
  // While the save runs the changes are being committed, so a navigation the save itself starts
  // (to the created record) must not be held back by the unsaved-changes guard.
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  // The values as saved. A change after a save is a new unsaved change, although the form
  // stays "submitted" until it is reset.
  const saved = useRef<unknown>(null);
  if (!submitted) saved.current = null;
  else if (saved.current === null) saved.current = values;
  return <Report dirty={changed && !submitting && !(submitted && saved.current === values)} onChange={onChange} />;
}

function Report({ dirty, onChange }: { dirty: boolean; onChange: (dirty: boolean) => void }) {
  useEffect(() => onChange(dirty), [dirty, onChange]);
  return null;
}

/** Rows of a list. Use it in a field whose value is an array. */
function ArrayField<Item>({
  label,
  newItem,
  addLabel,
  max = 50,
  children,
}: {
  label: ReactNode;
  newItem: () => Item;
  addLabel?: ReactNode;
  max?: number;
  children: (index: number) => ReactNode;
}) {
  const field = useFieldContext<Item[]>();
  const t = useTranslations("form");
  const add = useRef<HTMLButtonElement>(null);
  const items = field.state.value ?? [];
  const [keys, setKeys] = useState<number[]>([]);
  const nextKey = useRef(0);
  // Stable keys keep typed text with its row. They are completed after outside changes.
  const rowKeys = items.map((_, index) => keys[index] ?? -1 - index);
  return (
    <fieldset className="grid gap-4">
      <legend className="mb-2 font-medium text-sm">{label}</legend>
      {items.map((_, index) => (
        <div
          key={rowKeys[index]}
          className="grid gap-3 rounded-lg border border-border p-4"
          data-slot="array-row"
        >
          {children(index)}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => {
              setKeys(rowKeys.filter((_key, at) => at !== index));
              field.removeValue(index);
              add.current?.focus();
            }}
          >
            {t("removeItem", { number: index + 1 })}
          </Button>
        </div>
      ))}
      <Button
        ref={add}
        type="button"
        variant="outline"
        className="w-fit"
        disabled={items.length >= max}
        onClick={() => {
          setKeys([...rowKeys, ++nextKey.current]);
          field.pushValue(newItem());
        }}
      >
        {addLabel ?? t("add")}
      </Button>
    </fieldset>
  );
}

export interface WizardStep {
  id: string;
  title: ReactNode;
  /** Names of the fields that must be valid before the next step. */
  fields: readonly string[];
  content: ReactNode;
}

// The wizard works with any form, so field names are checked by the form at run time.
interface LooseForm {
  validateField(name: string, cause: "submit"): unknown;
  getFieldMeta(name: string): { errors: unknown[] } | undefined;
}

/** Steps of one form. All steps stay mounted, so values and errors are kept. */
function Wizard({ steps }: { steps: readonly WizardStep[] }) {
  const form = useFormContext() as unknown as LooseForm;
  const t = useTranslations("form");
  const [current, setCurrent] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    root.current?.querySelector<HTMLElement>(`[data-step="${current}"] h2`)?.focus();
  }, [current]);

  async function next() {
    const step = steps[current];
    if (!step || busy.current) return;
    busy.current = true;
    try {
      await Promise.all(step.fields.map((name) => form.validateField(name, "submit")));
    } finally {
      busy.current = false;
    }
    if (step.fields.some((name) => (form.getFieldMeta(name)?.errors.length ?? 0) > 0)) {
      requestAnimationFrame(() =>
        focusFirstInvalid(
          root.current?.querySelector<HTMLElement>(`[data-step="${current}"]`) ?? null,
        ),
      );
      return;
    }
    moved.current = true;
    setCurrent(current + 1);
  }

  const last = current === steps.length - 1;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Enter is handled for the inputs inside, which are the interactive elements.
    <div
      ref={root}
      className="grid gap-6"
      onKeyDown={(event) => {
        // Enter in an earlier step goes on instead of submitting the form.
        if (event.key !== "Enter" || last || event.nativeEvent.isComposing) return;
        if (event.target instanceof HTMLInputElement) {
          event.preventDefault();
          void next();
        }
      }}
    >
      {steps.map((step, index) => (
        <section key={step.id} data-step={index} hidden={index !== current} className="grid gap-6">
          <div>
            <p className="text-muted-foreground text-sm">
              {t("step", { current: index + 1, total: steps.length })}
            </p>
            <h2 tabIndex={-1} className="font-semibold text-lg">
              {step.title}
            </h2>
          </div>
          {step.content}
        </section>
      ))}
      <div className="flex justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={current === 0}
          onClick={() => {
            moved.current = true;
            setCurrent(current - 1);
          }}
        >
          {t("back")}
        </Button>
        {last ? (
          <SubmitButton />
        ) : (
          <Button type="button" onClick={() => void next()}>
            {t("next")}
          </Button>
        )}
      </div>
    </div>
  );
}

export const { useAppForm, withForm, withFieldGroup } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    ArrayField,
    CheckboxField,
    AsyncSelectField,
    DateField,
    NumberField,
    RadioField,
    SearchSelectField,
    SelectField,
    SwitchField,
    TextareaField,
    TextField,
    TimeField,
    UploadField,
  },
  formComponents: { DirtyObserver, ResetButton, Root, SubmitButton, Wizard },
});
