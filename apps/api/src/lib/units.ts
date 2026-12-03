/** Units of measure: labels and conversions. A unit's `factor` is its size in the dimension's base unit (kg = 1000 g). */

export type UnitLocale = "bn" | "en"

export interface UnitSymbols {
  symbolBn: string
  symbolEn: string
}

/** Bangla digits for bn, Latin for en. At most 3 decimals, no trailing zeros ("1.5", "১.৫"). */
export function formatQuantity(quantity: number, locale: UnitLocale): string {
  return new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US", { maximumFractionDigits: 3, useGrouping: false }).format(quantity)
}

/** "500 g" / "৫০০ গ্রাম": the pack content with its unit symbol. */
export function formatUnitLabel(quantity: number, unit: UnitSymbols, locale: UnitLocale = "bn"): string {
  return `${formatQuantity(quantity, locale)} ${locale === "bn" ? unit.symbolBn : unit.symbolEn}`
}

/** The pack content in the dimension's base unit (1.5 kg is 1500 g). Rounded to avoid float noise (0.1 * 3). */
export function baseQuantity(quantity: number, factor: number): number {
  return Math.round(quantity * factor * 1e6) / 1e6
}
