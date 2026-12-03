import type { Locale } from "@sosthirbazar/i18n";

/** `fill("Only {count} left", { count: 3 })`. Plain functions, so server and client components can both use them. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

export const pick = (lang: Locale, bn: string, en: string) => (lang === "bn" ? bn : en);

/** Western digits of a string shown as Bangla digits in the Bangla shop (phone numbers, codes). */
export const localDigits = (value: string, lang: Locale) =>
  lang === "bn" ? value.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)] ?? digit) : value;
