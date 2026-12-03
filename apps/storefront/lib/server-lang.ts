import { cookies } from "next/headers";
import { messages } from "@sosthirbazar/i18n/catalog";
import type { Locale } from "@sosthirbazar/i18n/locales";

/** The shop language on the server: the same `locale` cookie the client reads (lib/text.tsx), Bangla when there is none. */
export async function getServerText() {
  const store = await cookies();
  const lang: Locale = store.get("locale")?.value === "en" ? "en" : "bn";
  return { lang, s: messages[lang].storefront };
}
