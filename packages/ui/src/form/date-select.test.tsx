import { I18nProvider } from "@sosthirbazar/i18n";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fromIsoDate, toIsoDate, useAppForm } from "./index";

afterEach(cleanup);

function Form({ onSave, start = null }: { onSave: (v: unknown) => void; start?: string | null }) {
  const form = useAppForm({
    defaultValues: { day: start, country: null as string | null },
    onSubmit: ({ value }) => onSave(value),
  });
  return (
    <form.AppForm>
      <form.Root>
        <form.AppField name="day">
          {(field) => <field.DateField label="Day" min="2026-01-05" max="2026-01-25" />}
        </form.AppField>
        <form.AppField name="country">
          {(field) => (
            <field.SearchSelectField
              label="Country"
              options={[
                { value: "bd", label: "Bangladesh" },
                { value: "np", label: "Nepal" },
                { value: "jp", label: "Japan" },
              ]}
            />
          )}
        </form.AppField>
        <form.SubmitButton />
      </form.Root>
    </form.AppForm>
  );
}

describe("iso dates", () => {
  it("reads and writes calendar days without shifting", () => {
    expect(toIsoDate(fromIsoDate("2026-03-01") ?? new Date(0))).toBe("2026-03-01");
    for (const bad of ["2026-02-30", "2026-1-1", "x", "", null]) {
      expect(fromIsoDate(bad)).toBeUndefined();
    }
  });
});

describe("date field", () => {
  it("picks a day with the keyboard and keeps limits", async () => {
    const onSave = vi.fn();
    render(
      <I18nProvider locale="en">
        <Form onSave={onSave} start="2026-01-10" />
      </I18nProvider>,
    );
    const button = screen.getByRole("button", { name: /Day/ });
    expect(button.textContent).toContain("January 10, 2026");
    await userEvent.click(button);
    await waitFor(() => expect(document.activeElement?.textContent).toBe("10"));
    await userEvent.keyboard("{ArrowRight}{Enter}");
    await waitFor(() => expect(button.textContent).toContain("January 11, 2026"));
    await userEvent.click(button);
    const early = await screen.findByRole("button", { name: /January 4/ });
    expect(early.hasAttribute("disabled")).toBe(true);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ day: "2026-01-11", country: null }));
  });

  it("shows Bangla digits", async () => {
    render(
      <I18nProvider locale="bn">
        <Form onSave={vi.fn()} start="2026-01-10" />
      </I18nProvider>,
    );
    const button = screen.getByRole("button", { name: /Day/ });
    expect(button.textContent).not.toMatch(/[0-9]/);
    await userEvent.click(button);
    const grid = await screen.findByRole("grid");
    expect(grid.textContent).not.toMatch(/[0-9]/);
  });
});

describe("search select field", () => {
  it("filters as typed and stores the value", async () => {
    const onSave = vi.fn();
    render(
      <I18nProvider locale="en">
        <Form onSave={onSave} />
      </I18nProvider>,
    );
    await userEvent.type(screen.getByRole("combobox", { name: "Country" }), "ne");
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["Nepal"]);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ day: null, country: "np" }));
  });
});
