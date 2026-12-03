import type { Messages } from "./messages/en";

declare module "use-intl" {
  interface AppConfig {
    Messages: Messages;
    Locale: "en-US" | "bn-BD-u-nu-beng";
  }
}

export { useFormatter, useLocale, useNow, useTranslations } from "use-intl";
export { defaultLocale, isLocale, type Locale, locales } from "./locales";
export {
  defaultTimeZone,
  I18nProvider,
  messages,
  type I18nProviderProps,
  type MessageOverrides,
} from "./provider";
