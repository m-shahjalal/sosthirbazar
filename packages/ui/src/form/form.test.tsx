import { I18nProvider } from "@sosthirbazar/i18n";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  type Option,
  parseNumber,
  type UploadAdapter,
  type UploadedFile,
  uploadSchema,
  useAppForm,
} from "./index";

afterEach(cleanup);

const show = (ui: ReactNode, locale: "en" | "bn" = "en") =>
  render(<I18nProvider locale={locale}>{ui}</I18nProvider>);

describe("parseNumber", () => {
  it.each([
    ["", null],
    [" 12.5 ", 12.5],
    ["-3", -3],
    ["১২.৫", 12.5],
    ["1.", 1],
  ])("%j gives %s", (text, value) => expect(parseNumber(text)).toBe(value));
  it.each(["abc", "1e5", "1,000", "0x10", "-", "Infinity"])("%j is not a number", (text) =>
    expect(parseNumber(text)).toBeNaN(),
  );
});

const schema = z.object({
  name: z.string().min(1, "required"),
  age: z.number("number").nullable(),
  agree: z.boolean().refine((value) => value, "required"),
  plan: z
    .string("required")
    .nullable()
    .refine((value) => value !== null, "required"),
});

function Basic({ onSave }: { onSave: (value: unknown) => unknown }) {
  const form = useAppForm({
    defaultValues: {
      name: "",
      age: null as number | null,
      agree: false,
      plan: null as string | null,
    },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      await onSave(value);
    },
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="name">
          {(field) => <field.TextField label="Name" description="Full name" />}
        </form.AppField>
        <form.AppField name="age">{(field) => <field.NumberField label="Age" />}</form.AppField>
        <form.AppField name="agree">
          {(field) => <field.CheckboxField label="I agree" />}
        </form.AppField>
        <form.AppField name="plan">
          {(field) => (
            <field.RadioField
              label="Plan"
              options={[
                { value: "a", label: "Basic" },
                { value: "b", label: "Pro" },
              ]}
            />
          )}
        </form.AppField>
        <form.SubmitButton />
        <form.ResetButton />
      </form.Root>
    </form.AppForm>
  );
}

function Rows({
  onSave,
}: {
  onSave: (value: { people?: unknown; files?: unknown; first?: string }) => unknown;
}) {
  const form = useAppForm({
    defaultValues: { people: [{ name: "One" }, { name: "Two" }, { name: "Three" }] },
    onSubmit: ({ value }) => onSave(value),
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="people" mode="array">
          {(field) => (
            <field.ArrayField label="People" newItem={() => ({ name: "" })}>
              {(index) => (
                <form.AppField name={`people[${index}].name`}>
                  {(inner) => <inner.TextField label={`Name ${index + 1}`} />}
                </form.AppField>
              )}
            </field.ArrayField>
          )}
        </form.AppField>
        <form.SubmitButton />
      </form.Root>
    </form.AppForm>
  );
}

function Steps({
  onSave,
}: {
  onSave: (value: { people?: unknown; files?: unknown; first?: string }) => unknown;
}) {
  const form = useAppForm({
    defaultValues: { first: "", second: "" },
    onSubmit: ({ value }) => onSave(value),
  });
  const required = { onSubmit: z.string().min(1, "required") };
  return (
    <form.AppForm>
      <form.Root>
        <form.Wizard
          steps={[
            {
              id: "a",
              title: "Step A",
              fields: ["first"],
              content: (
                <form.AppField name="first" validators={required}>
                  {(field) => <field.TextField label="First" />}
                </form.AppField>
              ),
            },
            {
              id: "b",
              title: "Step B",
              fields: ["second"],
              content: (
                <form.AppField name="second" validators={required}>
                  {(field) => <field.TextField label="Second" />}
                </form.AppField>
              ),
            },
          ]}
        />
      </form.Root>
    </form.AppForm>
  );
}

function Search({
  load,
  onSave,
}: {
  load: (text: string, signal: AbortSignal) => Promise<readonly Option[]>;
  onSave: (value: unknown) => void;
}) {
  const form = useAppForm({
    defaultValues: { user: null as string | null },
    onSubmit: ({ value }) => onSave(value),
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="user">
          {(field) => <field.AsyncSelectField label="User" loadOptions={load} debounceMs={30} />}
        </form.AppField>
        <form.SubmitButton />
      </form.Root>
    </form.AppForm>
  );
}

function Upload({
  adapter,
  onSave,
}: {
  adapter: UploadAdapter;
  onSave: (value: { files: UploadedFile[] }) => unknown;
}) {
  const form = useAppForm({
    defaultValues: { files: [] as UploadedFile[] },
    validators: { onSubmit: z.object({ files: uploadSchema({ min: 1 }) }) },
    onSubmit: ({ value }) => onSave(value),
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="files">
          {(field) => (
            <field.UploadField label="Files" adapter={adapter} maxFiles={2} maxBytes={10} />
          )}
        </form.AppField>
        <form.SubmitButton />
      </form.Root>
    </form.AppForm>
  );
}

describe("form", () => {
  it.each([
    ["en", "Save", "This field is required."],
    ["bn", "সংরক্ষণ করুন", "এই ঘরটি পূরণ করা আবশ্যক।"],
  ] as const)(
    "%s: shows errors, describes the field and focuses it",
    async (locale, save, text) => {
      const onSave = vi.fn();
      show(<Basic onSave={onSave} />, locale);
      await userEvent.click(screen.getByRole("button", { name: save }));
      const input = screen.getByLabelText("Name");
      await waitFor(() => expect(document.activeElement).toBe(input));
      expect(input.getAttribute("aria-invalid")).toBe("true");
      const described = (input.getAttribute("aria-describedby") ?? "")
        .split(" ")
        .map((id) => document.getElementById(id)?.textContent);
      expect(described).toEqual(["Full name", text]);
      expect(onSave).not.toHaveBeenCalled();
    },
  );

  it("submits typed values once, with Bangla digits accepted", async () => {
    let finish: () => void = () => {};
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    show(<Basic onSave={onSave} />);
    await userEvent.type(screen.getByLabelText("Name"), "Ada");
    await userEvent.type(screen.getByLabelText("Age"), "৪২");
    await userEvent.click(screen.getByRole("checkbox", { name: "I agree" }));
    await userEvent.click(screen.getByRole("radio", { name: "Pro" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await userEvent.click(await screen.findByRole("button", { name: "Saving" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ name: "Ada", age: 42, agree: true, plan: "b" });
    act(() => finish());
    await screen.findByRole("button", { name: "Save" });
  });

  it("reports a failed save without its detail and allows another try", async () => {
    const onSave = vi
      .fn()
      .mockRejectedValueOnce(new Error("private"))
      .mockResolvedValueOnce(undefined);
    show(<Basic onSave={onSave} />);
    await userEvent.type(screen.getByLabelText("Name"), "Ada");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("radio", { name: "Pro" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/could not be saved/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("private");
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/could not be saved/)).toBeNull();
  });

  it("rejects text that is not a number", async () => {
    show(<Basic onSave={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Age"), "12abc");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter a number.")).toBeTruthy();
    expect((screen.getByLabelText("Age") as HTMLInputElement).value).toBe("12abc");
  });

  it("resets every field, also the number text", async () => {
    show(<Basic onSave={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Name"), "Ada");
    await userEvent.type(screen.getByLabelText("Age"), "4.");
    expect((screen.getByLabelText("Age") as HTMLInputElement).value).toBe("4.");
    await userEvent.type(screen.getByLabelText("Age"), "{Backspace}2");
    expect((screen.getByLabelText("Age") as HTMLInputElement).value).toBe("42");
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Age") as HTMLInputElement).value).toBe("");
  });
});

describe("array field", () => {
  it("adds and removes rows and keeps the values of the others", async () => {
    const onSave = vi.fn();
    show(<Rows onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove item 2" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add" }));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await userEvent.type(screen.getByLabelText("Name 3"), "Four");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        people: [{ name: "One" }, { name: "Three" }, { name: "Four" }],
      }),
    );
  });
});

describe("wizard", () => {
  it("checks a step, keeps values and submits at the end", async () => {
    const onSave = vi.fn();
    show(<Steps onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("First")));
    expect(screen.queryByRole("heading", { name: "Step B" })).toBeNull();
    await userEvent.type(screen.getByLabelText("First"), "one{Enter}");
    const heading = await screen.findByRole("heading", { name: "Step B" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect((screen.getByLabelText("First") as HTMLInputElement).value).toBe("one");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.type(await screen.findByLabelText("Second"), "two{Enter}");
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ first: "one", second: "two" }));
  });
});

describe("async select field", () => {
  it("searches after a pause, cancels old searches and stores the value", async () => {
    const onSave = vi.fn();
    const signals: AbortSignal[] = [];
    const load = vi.fn(async (text: string, signal: AbortSignal) => {
      signals.push(signal);
      return [{ value: `id-${text}`, label: `Result ${text}` }];
    });
    show(<Search load={load} onSave={onSave} />);
    const input = screen.getByRole("combobox", { name: "User" });
    await userEvent.type(input, "ada");
    await userEvent.click(await screen.findByRole("option", { name: "Result ada" }));
    expect(load.mock.calls.length).toBeLessThan(5);
    expect(signals.slice(0, -1).every((signal) => signal.aborted)).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ user: "id-ada" }));
    expect((input as HTMLInputElement).value).toBe("Result ada");
  });

  it("shows a failed search", async () => {
    show(<Search load={() => Promise.reject(new Error("private"))} onSave={vi.fn()} />);
    await userEvent.type(screen.getByRole("combobox"), "x");
    expect(await screen.findByText("The options could not be loaded.")).toBeTruthy();
  });
});

describe("upload field", () => {
  it("uploads, blocks saving until done, retries and aborts on removal", async () => {
    const onSave = vi.fn();
    const calls: {
      name: string;
      done: (id: string) => void;
      fail: () => void;
      signal: AbortSignal;
    }[] = [];
    const adapter = {
      upload: (file: File, { signal }: { signal: AbortSignal }) =>
        new Promise<{ id: string }>((resolve, reject) => {
          calls.push({
            name: file.name,
            done: (id) => resolve({ id }),
            fail: () => reject(new Error("private")),
            signal,
          });
        }),
    };
    show(<Upload adapter={adapter} onSave={onSave} />);
    const input = screen.getByLabelText("Files");
    const save = () => userEvent.click(screen.getByRole("button", { name: "Save" }));
    await userEvent.upload(input, new File(["12345678901"], "big.txt"));
    expect(await screen.findByText("big.txt is too large")).toBeTruthy();
    await userEvent.upload(input, [new File(["1"], "a.txt"), new File(["2"], "b.txt")]);
    expect(calls.map(({ name }) => name)).toEqual(["a.txt", "b.txt"]);
    await save();
    expect(await screen.findByText("Wait until every file is uploaded.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(calls[0]?.signal.aborted).toBe(true);
    await act(async () => calls[1]?.fail());
    await userEvent.click(await screen.findByRole("button", { name: "Try b.txt again" }));
    await act(async () => calls[2]?.done("id-b"));
    expect(await screen.findByText("b.txt uploaded")).toBeTruthy();
    await save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[0].files).toMatchObject([{ id: "id-b", status: "done" }]);
    expect(within(document.body).queryByText(/private/)).toBeNull();
  });
});
