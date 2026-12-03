import { type ReactNode, useMemo } from "react";
import { IntlProvider } from "use-intl";
import type { Locale } from "./locales";
import { messages } from "./catalog";
import type { Messages } from "./messages/en";

export { messages };
const intlLocale = { en: "en-US", bn: "bn-BD-u-nu-beng" } as const;

function fail(error: Error): never {
  throw error;
}

export const defaultTimeZone = "Asia/Dhaka";

/** Any part of the texts, for example `{ app: { title: "My admin" } }`. */
export type MessageOverrides = { [K in keyof Messages]?: DeepPartial<Messages[K]> };
type DeepPartial<T> = T extends string ? T : { [K in keyof T]?: DeepPartial<T[K]> };

function merge(base: object, change: object): object {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(change)) {
    const old = result[key];
    result[key] =
      typeof old === "object" && old !== null && typeof value === "object" && value !== null
        ? merge(old, value)
        : (value ?? old);
  }
  return result;
}

export interface I18nProviderProps {
  locale: Locale;
  timeZone?: string;
  /** Send the server's time to the browser, so that relative times match. */
  now?: Date;
  overrides?: Partial<Record<Locale, MessageOverrides>>;
  children: ReactNode;
}

export function I18nProvider({
  locale,
  timeZone = defaultTimeZone,
  now,
  overrides,
  children,
}: I18nProviderProps) {
  const change = overrides?.[locale];
  const texts = useMemo(
    () => (change ? (merge(messages[locale], change) as Messages) : messages[locale]),
    [locale, change],
  );
  return (
    <IntlProvider
      locale={intlLocale[locale]}
      messages={texts}
      timeZone={timeZone}
      {...(now ? { now } : {})}
      onError={fail}
      getMessageFallback={({ error }) => fail(error)}
    >
      {children}
    </IntlProvider>
  );
}
