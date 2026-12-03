import { I18nProvider } from "@sosthirbazar/i18n";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { Combobox, ComboboxInput } from "./combobox";

// The id was duplicated in the server HTML, which is what the browser receives first.
it("gives the input and its trigger different ids", () => {
  const html = renderToString(
    <I18nProvider locale="en">
      <Combobox items={["a", "b"]}>
        <ComboboxInput aria-label="Fruit" showTrigger showClear />
      </Combobox>
    </I18nProvider>,
  );
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  expect(ids.length).toBeGreaterThan(1);
  expect(new Set(ids).size).toBe(ids.length);
});
