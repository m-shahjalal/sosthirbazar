import { useFormatter, useLocale } from "@bagdad/i18n"
import { useCallback, useMemo } from "react"

/** Number, money and date formatting that follows the selected language (Bangla digits in bn). */
export function useFormat() {
  const format = useFormatter()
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
      format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }),
    [format],
  )
  const time = useCallback((value: string | number | Date) => format.dateTime(new Date(value), { timeStyle: "short" }), [format])
  const percent = useCallback(
    (value: number) => format.number(value / 100, { style: "percent", maximumFractionDigits: 1 }),
    [format],
  )
  return useMemo(() => ({ number, money, compact, date, dateTime, time, percent }), [number, money, compact, date, dateTime, time, percent])
}

/** The selected language as "bn" or "en", for picking the Bangla or English name of a library entry. */
export function useLang(): "bn" | "en" {
  return useLocale().startsWith("bn") ? "bn" : "en"
}
