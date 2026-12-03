import { I18nProvider, type Locale } from "@sosthirbazar/i18n";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";

/** jsdom has no matchMedia; the sidebar's mobile hook needs one. */
export function stubMatchMedia(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

export function renderWithI18n(ui: ReactElement, locale: Locale = "en") {
  return render(<I18nProvider locale={locale}>{ui}</I18nProvider>);
}

export function serverHtml(ui: ReactElement, locale: Locale = "en"): string {
  return renderToString(<I18nProvider locale={locale}>{ui}</I18nProvider>);
}

/** Layout-level data-slot names (page chrome and template slots, not inner element slots). */
export function layoutSlots(container: Element, prefix: string): string[] {
  const own = new RegExp(`^(page-container|page-header|${prefix}-.+|${prefix})$`);
  return [...container.querySelectorAll("[data-slot]")]
    .map((node) => node.getAttribute("data-slot") ?? "")
    .filter((slot) => own.test(slot) && !slot.startsWith("page-header-"));
}
