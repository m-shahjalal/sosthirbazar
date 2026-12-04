import { useFormatter, useLocale } from "@bagdad/i18n"
import { useCallback, useMemo } from "react"

const banglaDayPeriod: Record<string, string> = { AM: "পূর্বাহ্ণ", PM: "অপরাহ্ণ" }

/** ICU prints "AM"/"PM" even for Bangla; show the Bangla words instead (the text is otherwise untouched). */
export function banglaDayPeriods(text: string, locale: string): string {
  return locale.startsWith("bn") ? text.replace(/\b(AM|PM)\b/g, (period) => banglaDayPeriod[period] ?? period) : text
}

/** `+8801712345678` or `01712345678` as `01712-345678`; anything that is not a Bangladeshi mobile number is returned as typed. */
export function formatPhoneDigits(value: string): string {
  const digits = value.replace(/[\s\-().]/g, "").replace(/^\+?880/, "0")
  return /^01[3-9]\d{8}$/.test(digits) ? `${digits.slice(0, 5)}-${digits.slice(5)}` : value
}

/** ASCII digits as Bangla digits on the Bangla UI. */
export function localizeDigits(text: string, locale: string): string {
  return locale.startsWith("bn") ? text.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)] ?? digit) : text
}

const banglaCities: Record<string, string> = {
  dhaka: "ঢাকা",
  chattogram: "চট্টগ্রাম",
  chittagong: "চট্টগ্রাম",
  gazipur: "গাজীপুর",
  narayanganj: "নারায়ণগঞ্জ",
  sylhet: "সিলেট",
  khulna: "খুলনা",
  rajshahi: "রাজশাহী",
  barishal: "বরিশাল",
  barisal: "বরিশাল",
  rangpur: "রংপুর",
  mymensingh: "ময়মনসিংহ",
}

/** A city name in the language of the page: known English names become Bangla on the Bangla UI. */
export function cityName(city: string, locale: string): string {
  return locale.startsWith("bn") ? (banglaCities[city.trim().toLowerCase()] ?? city) : city
}

/** An address line with known English city names turned into Bangla on the Bangla UI ("উত্তরা, Dhaka" becomes "উত্তরা, ঢাকা"). */
export function addressText(address: string, locale: string): string {
  return address
    .split(",")
    .map((part) => {
      const translated = cityName(part, locale)
      return translated === part ? part : `${part.match(/^\s*/)?.[0] ?? ""}${translated}`
    })
    .join(",")
}

/** Number, money and date formatting that follows the selected language (Bangla digits in bn). */
export function useFormat() {
  const format = useFormatter()
  const locale = useLocale()
  const number = useCallback((value: number) => format.number(value), [format])
  // Bangladeshi convention puts the taka sign first in both languages: ৳১,২৫০ and ৳1,250.
  const money = useCallback(
    (value: number) => `${value < 0 ? "-" : ""}৳${format.number(Math.abs(value), { maximumFractionDigits: 2 })}`,
    [format],
  )
  const compact = useCallback(
    (value: number) => format.number(value, { notation: "compact", maximumFractionDigits: 1 }),
    [format],
  )
  const date = useCallback(
    (value: string | number | Date) => format.dateTime(new Date(value), { dateStyle: "medium" }),
    [format],
  )
  const dateTime = useCallback(
    (value: string | number | Date) =>
      banglaDayPeriods(format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }), locale),
    [format, locale],
  )
  const time = useCallback(
    (value: string | number | Date) => banglaDayPeriods(format.dateTime(new Date(value), { timeStyle: "short" }), locale),
    [format, locale],
  )
  const percent = useCallback(
    (value: number) => format.number(value / 100, { style: "percent", maximumFractionDigits: 1 }),
    [format],
  )
  // One phone format everywhere (customers, store hotline, senders), with Bangla digits on the Bangla UI.
  const phone = useCallback((value: string) => localizeDigits(formatPhoneDigits(value), locale), [locale])
  const address = useCallback((value: string) => addressText(value, locale), [locale])
  const city = useCallback((value: string) => cityName(value, locale), [locale])
  return useMemo(() => ({ number, money, compact, date, dateTime, time, percent, phone, city, address }), [number, money, compact, date, dateTime, time, percent, phone, city, address])
}

/** The selected language as "bn" or "en", for picking the Bangla or English name of a library entry. */
export function useLang(): "bn" | "en" {
  return useLocale().startsWith("bn") ? "bn" : "en"
}
