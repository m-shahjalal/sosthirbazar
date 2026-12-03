import { I18nProvider, type Locale } from "@sosthirbazar/i18n";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";

/** Renders an element inside the i18n provider and returns a user-event session. */
export function renderUi(ui: ReactElement, locale: Locale = "en") {
  const user = userEvent.setup();
  const result = render(ui, {
    wrapper: ({ children }) => <I18nProvider locale={locale}>{children}</I18nProvider>,
  });

  return { user, ...result };
}
