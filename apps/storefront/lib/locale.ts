import type { Locale } from "@bagdad/i18n";

/**
 * The English shop is hidden for the MVP: the storefront is Bangla only and the language switch is not drawn. The code stays so it
 * can come back with `NEXT_PUBLIC_LANGUAGE_SWITCH=on` (inlined at build time, like the other NEXT_PUBLIC_ switches).
 */
export const LANGUAGE_SWITCH_ENABLED = process.env.NEXT_PUBLIC_LANGUAGE_SWITCH?.trim().toLowerCase() === "on";

/** The shop language for a `locale` cookie value: English only when the switch is on and the visitor chose it, Bangla otherwise. */
export function resolveLang(cookie: string | undefined, enabled: boolean = LANGUAGE_SWITCH_ENABLED): Locale {
  return enabled && cookie === "en" ? "en" : "bn";
}
