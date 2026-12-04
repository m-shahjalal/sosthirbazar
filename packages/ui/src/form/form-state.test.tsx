import { I18nProvider } from "@bagdad/i18n";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canLeave, closeAll, defineOverlay, OverlayHost, OverlayParts, open } from "../overlays";
import { type Option, useAppForm } from "./index";

afterEach(() => {
  act(() => closeAll());
  cleanup();
});

const show = (ui: React.ReactNode, locale: "en" | "bn" = "en") =>
  render(<I18nProvider locale={locale}>{ui}</I18nProvider>);

function Observed({ onDirty }: { onDirty: (dirty: boolean) => void }) {
  const form = useAppForm({ defaultValues: { name: "" }, onSubmit: () => {} });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
        <form.DirtyObserver onChange={onDirty} />
        <form.SubmitButton />
        <form.ResetButton />
      </form.Root>
    </form.AppForm>
  );
}

describe("DirtyObserver", () => {
  it("reports dirty after a change, clean after a submit and after a reset", async () => {
    const onDirty = vi.fn();
    show(<Observed onDirty={onDirty} />);
    const last = () => onDirty.mock.calls.at(-1)?.[0];
    await waitFor(() => expect(last()).toBe(false));
    await userEvent.type(screen.getByLabelText("Name"), "Ada");
    await waitFor(() => expect(last()).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(last()).toBe(false));
    // Editing again after a save is a new unsaved change.
    await userEvent.type(screen.getByLabelText("Name"), "x");
    await waitFor(() => expect(last()).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(last()).toBe(false));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("");
  });

  it("reports an unchanged value as clean when typed back", async () => {
    const onDirty = vi.fn();
    show(<Observed onDirty={onDirty} />);
    await userEvent.type(screen.getByLabelText("Name"), "a");
    await waitFor(() => expect(onDirty.mock.calls.at(-1)?.[0]).toBe(true));
    await userEvent.type(screen.getByLabelText("Name"), "{Backspace}");
    await waitFor(() => expect(onDirty.mock.calls.at(-1)?.[0]).toBe(false));
  });
});

describe("DirtyObserver while saving", () => {
  it("is clean while the save runs, so the save can navigate away", async () => {
    const onDirty = vi.fn();
    let finish: (fail: boolean) => void = () => {};
    function Saving() {
      const form = useAppForm({
        defaultValues: { name: "" },
        onSubmit: () =>
          new Promise<void>((resolve, reject) => {
            finish = (fail) => (fail ? reject(new Error("x")) : resolve());
          }).catch(() => {}),
      });
      return (
        <form.AppForm>
          <form.Root>
            <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
            <form.DirtyObserver onChange={onDirty} />
            <form.SubmitButton />
          </form.Root>
        </form.AppForm>
      );
    }
    show(<Saving />);
    const last = () => onDirty.mock.calls.at(-1)?.[0];
    await userEvent.type(screen.getByLabelText("Name"), "Ada");
    await waitFor(() => expect(last()).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(last()).toBe(false));
    act(() => finish(true));
  });
});

describe("DirtyObserver with an overlay guard", () => {
  const guard = vi.fn(() => false);
  const editor = defineOverlay<{ name: string }, string>({
    kind: "sheet",
    component: ({ input, done, setGuard }) => {
      const form = useAppForm({
        defaultValues: { name: input.name },
        onSubmit: ({ value }) => done(value.name),
      });
      const onDirty = useCallback((dirty: boolean) => setGuard(dirty ? guard : null), [setGuard]);
      return (
        <form.AppForm>
          <form.Root>
            <OverlayParts.Title>Edit name</OverlayParts.Title>
            <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
            <form.DirtyObserver onChange={onDirty} />
            <form.SubmitButton />
            <form.ResetButton />
          </form.Root>
        </form.AppForm>
      );
    },
  });

  it("only asks before leaving while there are unsaved changes", async () => {
    guard.mockClear();
    show(<OverlayHost />);
    let outcome: ReturnType<typeof open<{ name: string }, string>> | undefined;
    act(() => {
      outcome = open(editor, { name: "Ada" });
    });
    const input = await screen.findByLabelText("Name");
    expect(await canLeave()).toBe(true);
    expect(guard).not.toHaveBeenCalled();
    await userEvent.type(input, "x");
    await waitFor(async () => expect(await canLeave()).toBe(false));
    expect(guard).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(async () => expect(await canLeave()).toBe(true));
    await userEvent.type(input, "y");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await outcome).toEqual({ status: "done", value: "Aday" });
  });
});

function Conditional({ onSave }: { onSave: (value: unknown) => void }) {
  const form = useAppForm({
    defaultValues: { company: false, name: "" },
    onSubmit: ({ value }) => onSave(value),
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="company">
          {(field) => <field.CheckboxField label="For a company" />}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.company}>
          {(company) =>
            company ? (
              <form.AppField name="name">
                {(field) => <field.TextField label="Company name" />}
              </form.AppField>
            ) : null
          }
        </form.Subscribe>
        <form.SubmitButton />
        <form.ResetButton />
      </form.Root>
    </form.AppForm>
  );
}

describe("conditional field", () => {
  it.each([
    ["en", "For a company", "Company name", "Reset"],
    ["bn", "For a company", "Company name", "রিসেট"],
  ] as const)(
    "%s: appears with its value kept, hides again and reset hides it",
    async (locale, toggle, label, reset) => {
      const onSave = vi.fn();
      show(<Conditional onSave={onSave} />, locale);
      expect(screen.queryByLabelText(label)).toBeNull();
      await userEvent.click(screen.getByRole("checkbox", { name: toggle }));
      await userEvent.type(await screen.findByLabelText(label), "Acme");
      await userEvent.click(screen.getByRole("checkbox", { name: toggle }));
      expect(screen.queryByLabelText(label)).toBeNull();
      await userEvent.click(screen.getByRole("checkbox", { name: toggle }));
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe("Acme");
      await userEvent.click(screen.getByRole("button", { name: reset }));
      expect(screen.queryByLabelText(label)).toBeNull();
    },
  );
});

const people: Option[] = [
  { value: "id-ada", label: "Ada" },
  { value: "id-grace", label: "Grace" },
];
const load = async () => people;

function Resettable({
  initialDate,
  initialUser,
}: {
  initialDate: string | null;
  initialUser: string | null;
}) {
  const form = useAppForm({
    defaultValues: { user: initialUser, date: initialDate },
    onSubmit: () => {},
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="user">
          {(field) => (
            <field.AsyncSelectField
              label="User"
              loadOptions={load}
              debounceMs={0}
              {...(initialUser
                ? { initialOption: people.find((p) => p.value === initialUser) ?? null }
                : {})}
            />
          )}
        </form.AppField>
        <form.AppField name="date">{(field) => <field.DateField label="Start" />}</form.AppField>
        <form.ResetButton />
      </form.Root>
    </form.AppForm>
  );
}

describe("reset of async select and date fields", () => {
  it("restores an empty default and its displayed text", async () => {
    show(<Resettable initialDate={null} initialUser={null} />);
    const user = screen.getByRole("combobox", { name: "User" }) as HTMLInputElement;
    await userEvent.click(user);
    await userEvent.click(await screen.findByRole("option", { name: "Grace" }));
    expect(user.value).toBe("Grace");
    await userEvent.click(screen.getByRole("button", { name: /^Start/ }));
    const cells = await screen.findAllByRole("gridcell");
    await userEvent.click(within(cells[10] as HTMLElement).getByRole("button"));
    expect(screen.getByRole("button", { name: /^Start/ }).textContent).not.toContain(
      "Choose a date",
    );
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(user.value).toBe(""));
    expect(screen.getByRole("button", { name: /^Start/ }).textContent).toContain("Choose a date");
  });

  it("restores a set default and its displayed text", async () => {
    show(<Resettable initialDate="2024-03-05" initialUser="id-ada" />);
    const user = screen.getByRole("combobox", { name: "User" }) as HTMLInputElement;
    const date = () => screen.getByRole("button", { name: /^Start/ });
    expect(user.value).toBe("Ada");
    expect(date().textContent).toContain("March 5, 2024");
    await userEvent.click(user);
    await userEvent.click(await screen.findByRole("option", { name: "Grace" }));
    expect(user.value).toBe("Grace");
    await userEvent.click(date());
    await userEvent.click(await screen.findByRole("button", { name: /Clear date/i }));
    expect(date().textContent).toContain("Choose a date");
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(user.value).toBe("Ada"));
    expect(date().textContent).toContain("March 5, 2024");
  });
});
