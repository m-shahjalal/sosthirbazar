import type { Locale } from "@bagdad/i18n";

/** `fill("Only {count} left", { count: 3 })`. Plain functions, so server and client components can both use them. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

export const pick = (lang: Locale, bn: string, en: string) => (lang === "bn" ? bn : en);

/** Western digits of a string shown as Bangla digits in the Bangla shop (phone numbers, codes). */
export const localDigits = (value: string, lang: Locale) =>
  lang === "bn" ? value.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)] ?? digit) : value;

/** A `tel:` link for a phone number the admin typed in any digits and format ("০১৭০০-০০০০০০", "+880 1700 000000"). */
export const telHref = (value: string) => `tel:${value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))).replace(/[^\d+]/g, "")}`;

/** A `wa.me` link for a Bangladeshi WhatsApp number typed in any digits and format; empty when it has no digits. */
export const whatsappHref = (value: string) => {
  const digits = value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))).replace(/\D/g, "");
  return digits ? `https://wa.me/${digits.startsWith("0") ? `88${digits}` : digits}` : "";
};
