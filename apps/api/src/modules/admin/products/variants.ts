import { asc, inArray, type SQL, sql } from "drizzle-orm"
import type { SQLiteColumn } from "drizzle-orm/sqlite-core"

import type { Db } from "../../../database/client"
import { defaultLowStockThreshold, maxProductOptions, maxVariantsPerProduct, optionValues, productOptions, variantOptionValues, variants } from "../../../database/schema"

export { maxProductOptions, maxVariantsPerProduct }

export interface OptionValueRef {
  optionId: string
  valueId: string
}

/** Variants are keyed by the set of their option values; the key does not depend on the order. */
export function combinationKey(values: readonly OptionValueRef[]): string {
  return values
    .map((value) => `${value.optionId}:${value.valueId}`)
    .sort()
    .join("|")
}

/** Every combination of one value per option, first option varying slowest. [] options gives one empty combination. */
export function combinations(valueIdsPerOption: readonly (readonly string[])[]): string[][] {
  return valueIdsPerOption.reduce<string[][]>(
    (acc, ids) => acc.flatMap((prefix) => ids.map((id) => [...prefix, id])),
    [[]],
  )
}

/** The number of variants a set of options would generate. */
export function combinationCount(valueIdsPerOption: readonly (readonly string[])[]): number {
  return valueIdsPerOption.reduce((total, ids) => total * ids.length, 1)
}

export type VariantSetError =
  | "too_many_options"
  | "duplicate_option"
  | "option_without_values"
  | "too_many_variants"
  | "no_variants"
  | "default_variant_only"
  | "missing_option_value"
  | "value_not_selected"
  | "duplicate_combination"
  | "duplicate_sku"
  | "duplicate_barcode"

export interface VariantSetInput {
  options: readonly { optionId: string; valueIds: readonly string[] }[]
  variants: readonly { sku?: string | undefined; barcode?: string | null | undefined; optionValues: readonly OptionValueRef[] }[]
}

/**
 * Structural rules for the variants of one product, independent of the database: at most 3 options and
 * 100 variants, one variant without options, one value per option, no repeated combination, SKU or barcode.
 * Returns the first problem (with the index of the offending variant when it is about one) or null.
 */
export function checkVariantSet(input: VariantSetInput): { error: VariantSetError; index?: number } | null {
  const { options, variants: rows } = input
  if (options.length > maxProductOptions) return { error: "too_many_options" }
  if (new Set(options.map((option) => option.optionId)).size !== options.length) return { error: "duplicate_option" }
  if (options.some((option) => option.valueIds.length === 0)) return { error: "option_without_values" }
  if (rows.length === 0) return { error: "no_variants" }
  if (rows.length > maxVariantsPerProduct) return { error: "too_many_variants" }
  if (options.length === 0 && rows.length > 1) return { error: "default_variant_only" }

  const selected = new Map(options.map((option) => [option.optionId, new Set(option.valueIds)]))
  const seen = new Set<string>()
  const skus = new Set<string>()
  const barcodes = new Set<string>()
  for (const [index, row] of rows.entries()) {
    const byOption = new Map(row.optionValues.map((value) => [value.optionId, value.valueId]))
    if (row.optionValues.length !== options.length || byOption.size !== options.length) return { error: "missing_option_value", index }
    for (const [optionId, valueId] of byOption) {
      if (!selected.get(optionId)?.has(valueId)) return { error: "value_not_selected", index }
    }
    const key = combinationKey(row.optionValues)
    if (seen.has(key)) return { error: "duplicate_combination", index }
    seen.add(key)
    const sku = row.sku?.trim().toLowerCase()
    if (sku) {
      if (skus.has(sku)) return { error: "duplicate_sku", index }
      skus.add(sku)
    }
    const barcode = row.barcode?.trim().toLowerCase()
    if (barcode) {
      if (barcodes.has(barcode)) return { error: "duplicate_barcode", index }
      barcodes.add(barcode)
    }
  }
  return null
}

/** A variant can be ordered when it has stock, or when it may be sold at zero (backorder). */
export function isSellable(variant: { stockQuantity: number; continueSelling: boolean }): boolean {
  return variant.stockQuantity > 0 || variant.continueSelling
}

/** Units that are on backorder: ordered beyond stock (only possible with continue selling). */
export function backorderCount(variant: { stockQuantity: number; continueSelling: boolean }): number {
  return variant.continueSelling && variant.stockQuantity < 0 ? -variant.stockQuantity : 0
}

export type StockLevel = "in" | "low" | "out"
export { defaultLowStockThreshold }

/** Out at 0 or less (a negative value is a backorder), low up to the variant's own threshold, otherwise in. */
export function stockLevelOf(quantity: number, threshold: number = defaultLowStockThreshold): StockLevel {
  if (quantity <= 0) return "out"
  return quantity <= threshold ? "low" : "in"
}

/** The same rule as SQL over a stock expression and a threshold expression. */
export const variantLevelSql = (stock: SQL | SQLiteColumn, threshold: SQL | SQLiteColumn) =>
  sql<StockLevel>`case when ${stock} <= 0 then 'out' when ${stock} <= ${threshold} then 'low' else 'in' end`

/**
 * Level of a product: the worst level of its active variants (out, then low, then in); a product with no
 * active variant is out. Table-qualified by hand like the other product subqueries (see products.ts).
 */
export const productLevelSql = sql<StockLevel>`case
  when not exists (select 1 from variants where variants.product_id = products.id and variants.status = 'active') then 'out'
  when exists (select 1 from variants where variants.product_id = products.id and variants.status = 'active' and variants.stock_quantity <= 0) then 'out'
  when exists (select 1 from variants where variants.product_id = products.id and variants.status = 'active' and variants.stock_quantity <= variants.low_stock_threshold) then 'low'
  else 'in' end`

export interface VariantTitle {
  bn: string
  en: string
}

/** "500 g / Pack of 2": the labels of the variant's option values in the product's option order, or "" without options. */
export async function loadVariantTitles(db: Db, variantIds: readonly string[]): Promise<Map<string, VariantTitle>> {
  const titles = new Map<string, VariantTitle>()
  if (variantIds.length === 0) return titles
  // Chunked: D1 allows 100 bound parameters per statement.
  for (let start = 0; start < variantIds.length; start += 90) {
    const rows = await db
      .select({
        variantId: variantOptionValues.variantId,
        labelBn: optionValues.labelBn,
        labelEn: optionValues.labelEn,
      })
      .from(variantOptionValues)
      .innerJoin(variants, sql`${variants.id} = ${variantOptionValues.variantId}`)
      .innerJoin(
        productOptions,
        sql`${productOptions.productId} = ${variants.productId} and ${productOptions.optionId} = ${variantOptionValues.optionId}`,
      )
      .innerJoin(optionValues, sql`${optionValues.id} = ${variantOptionValues.optionValueId}`)
      .where(inArray(variantOptionValues.variantId, variantIds.slice(start, start + 90)))
      .orderBy(asc(variantOptionValues.variantId), asc(productOptions.position))
    for (const row of rows) {
      const current = titles.get(row.variantId) ?? { bn: "", en: "" }
      titles.set(row.variantId, {
        bn: current.bn ? `${current.bn} / ${row.labelBn}` : row.labelBn,
        en: current.en ? `${current.en} / ${row.labelEn}` : row.labelEn,
      })
    }
  }
  for (const id of variantIds) if (!titles.has(id)) titles.set(id, { bn: "", en: "" })
  return titles
}
