import type { Locale } from "./locales";
import { bn } from "./messages/bn";
import { type Messages, en } from "./messages/en";

/** The message tables without any React or use-intl import, so server components can read them. */
export const messages: Record<Locale, Messages> = { en, bn };
