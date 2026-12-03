import { defaultLocale, isLocale } from "@sosthirbazar/i18n";
import { SIDEBAR_COOKIE_NAME } from "@sosthirbazar/ui/elements/sidebar";
import { readSidebarOpen } from "@sosthirbazar/ui/layout";
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

export type Theme = "light" | "dark";

export const getPreferences = createServerFn().handler(() => {
  const locale = getCookie("locale");
  const theme: Theme = getCookie("theme") === "dark" ? "dark" : "light";
  return {
    locale: isLocale(locale) ? locale : defaultLocale,
    theme,
    sidebarOpen:
      readSidebarOpen(`${SIDEBAR_COOKIE_NAME}=${getCookie(SIDEBAR_COOKIE_NAME) ?? ""}`) ?? true,
    // The browser uses the server's time, so relative times match the server's HTML.
    now: new Date(),
  };
});

export function savePreference(name: "locale" | "theme", value: string) {
  // biome-ignore lint/suspicious/noDocumentCookie: values come from fixed lists, and the Cookie Store API is not used so that every browser and plain HTTP work.
  document.cookie = `${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
}
