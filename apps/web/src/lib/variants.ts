/** Variants editor logic: pure functions over plain values, so the product form and the tests share them. */

export const maxOptions = 3
export const maxVariants = 100

export type Locale = "bn" | "en"

export interface LibraryValue {
  id: string
  labelBn: string
  labelEn: string
  sortOrder: number
  usedBy: number
}

export interface LibraryEntry {
  id: string
  nameBn: string
  nameEn: string
  sortOrder: number
  isFilter?: boolean
  usedBy: number
  values: LibraryValue[]
}

export interface UnitEntry {
  id: string
  dimension: "weight" | "volume" | "count" | "pack"
  code: string
  nameBn: string
  nameEn: string
  symbolBn: string
  symbolEn: string
  factor: number
  status: "active" | "inactive"
  sortOrder: number
  usedBy: number
}

export interface OptionSelection {
  optionId: string
  valueIds: string[]
}

export interface OptionValueRef {
  optionId: string
  valueId: string
}

export interface VariantRow {
  /** Client key, stable while editing. */
  key: string
  /** Set for a saved variant. */
  id: string | null
  sku: string
  barcode: string
  price: number | null
  compareAtPrice: number | null
  costPrice: number | null
  unitId: string | null
  unitQuantity: number | null
  /** The opening stock of a new row; for a saved row the stock now (read only, changed by adjusting stock). */
  stockQuantity: number | null
  /** Low stock at or below this many units. */
  lowStockThreshold: number | null
  continueSelling: boolean
  approximateWeight: boolean
  imageId: string | null
  status: "active" | "archived"
  optionValues: OptionValueRef[]
  orderCount: number
}

export interface ImageItem {
  id: string
  url: string
  altText: string | null
  isPrimary: boolean
}

/** What a new variant gets (the API default). */
export const defaultLowStockThreshold = 10

export const combinationKey = (values: readonly OptionValueRef[]) =>
  values
    .map((value) => `${value.optionId}:${value.valueId}`)
    .sort()
    .join("|")

let counter = 0
export const newKey = () => `row-${Date.now().toString(36)}-${(counter++).toString(36)}`

export function emptyRow(unitId: string | null): VariantRow {
  return {
    key: newKey(),
    id: null,
    sku: "",
    barcode: "",
    price: null,
    compareAtPrice: null,
    costPrice: null,
    unitId,
    unitQuantity: 1,
    stockQuantity: 0,
    lowStockThreshold: defaultLowStockThreshold,
    continueSelling: false,
    approximateWeight: false,
    imageId: null,
    status: "active",
    optionValues: [],
    orderCount: 0,
  }
}

/** Every combination of one value per option, first option varying slowest. No options gives one empty combination. */
export function combinations(selections: readonly OptionSelection[]): OptionValueRef[][] {
  return selections.reduce<OptionValueRef[][]>(
    (acc, selection) => acc.flatMap((prefix) => selection.valueIds.map((valueId) => [...prefix, { optionId: selection.optionId, valueId }])),
    [[]],
  )
}

export function combinationCount(selections: readonly OptionSelection[]): number {
  return selections.reduce((total, selection) => total * selection.valueIds.length, 1)
}

/**
 * Rows for a set of selections. A row whose combination still exists is kept as it is (SKU, price, stock, id);
 * a new combination copies the price, unit and flags of the first row. The default variant of a product that had
 * no options moves to the first combination, and when the options go away the first row becomes the default.
 */
export function syncRows(rows: readonly VariantRow[], selections: readonly OptionSelection[]): VariantRow[] {
  const wanted = combinations(selections)
  const template = rows[0]
  const byKey = new Map(rows.map((row) => [combinationKey(row.optionValues), row]))
  const loneDefault = rows.length === 1 && rows[0]?.optionValues.length === 0 ? rows[0] : undefined
  return wanted.map((optionValues, index) => {
    const existing = byKey.get(combinationKey(optionValues)) ?? (index === 0 ? loneDefault : undefined)
    if (existing) return { ...existing, optionValues }
    return {
      ...(template ? { ...emptyRow(template.unitId), price: template.price, compareAtPrice: null, costPrice: template.costPrice, unitQuantity: template.unitQuantity, approximateWeight: template.approximateWeight, continueSelling: template.continueSelling } : emptyRow(null)),
      key: newKey(),
      optionValues,
    }
  })
}

export type RowErrorField = "sku" | "barcode" | "price" | "compareAtPrice" | "costPrice" | "unitId" | "unitQuantity" | "stockQuantity" | "lowStockThreshold"
export type RowErrors = Record<string, Partial<Record<RowErrorField, "required" | "positive" | "wholeNumber" | "duplicate" | "compareAt" | "decimals" | "taken">>>

const twoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6

/** Problems a person can fix before saving, per row key. The API checks the same rules again. */
export function validateRows(rows: readonly VariantRow[]): RowErrors {
  const errors: RowErrors = {}
  const add = (row: VariantRow, field: RowErrorField, error: RowErrors[string][RowErrorField]) => {
    errors[row.key] = { ...errors[row.key], [field]: error }
  }
  const seenSku = new Map<string, string>()
  const seenBarcode = new Map<string, string>()
  for (const row of rows) {
    if (row.price === null) add(row, "price", "required")
    else if (!(row.price > 0)) add(row, "price", "positive")
    else if (!twoDecimals(row.price)) add(row, "price", "decimals")
    if (row.compareAtPrice !== null) {
      if (!twoDecimals(row.compareAtPrice)) add(row, "compareAtPrice", "decimals")
      else if (row.price !== null && row.compareAtPrice < row.price) add(row, "compareAtPrice", "compareAt")
    }
    if (row.costPrice !== null && !(row.costPrice >= 0 && twoDecimals(row.costPrice))) add(row, "costPrice", "decimals")
    if (!row.unitId) add(row, "unitId", "required")
    if (row.unitQuantity === null || !(row.unitQuantity > 0)) add(row, "unitQuantity", "positive")
    if (!row.id && row.stockQuantity !== null && (!Number.isInteger(row.stockQuantity) || row.stockQuantity < 0)) add(row, "stockQuantity", "wholeNumber")
    if (row.lowStockThreshold === null || !Number.isInteger(row.lowStockThreshold) || row.lowStockThreshold < 0) add(row, "lowStockThreshold", "wholeNumber")
    const sku = row.sku.trim().toLowerCase()
    if (sku) {
      if (seenSku.has(sku)) {
        add(row, "sku", "duplicate")
        const first = rows.find((other) => other.key === seenSku.get(sku))
        if (first) add(first, "sku", "duplicate")
      } else seenSku.set(sku, row.key)
    }
    const barcode = row.barcode.trim().toLowerCase()
    if (barcode) {
      if (seenBarcode.has(barcode)) {
        add(row, "barcode", "duplicate")
        const first = rows.find((other) => other.key === seenBarcode.get(barcode))
        if (first) add(first, "barcode", "duplicate")
      } else seenBarcode.set(barcode, row.key)
    }
  }
  return errors
}

/** The label of a row's option values in the product's option order, "" for the default variant. */
export function rowTitle(row: Pick<VariantRow, "optionValues">, selections: readonly OptionSelection[], library: readonly LibraryEntry[], locale: Locale): string {
  return selections
    .map((selection) => {
      const valueId = row.optionValues.find((value) => value.optionId === selection.optionId)?.valueId
      const value = library.find((option) => option.id === selection.optionId)?.values.find((candidate) => candidate.id === valueId)
      return value ? (locale === "bn" ? value.labelBn : value.labelEn) : ""
    })
    .filter(Boolean)
    .join(" / ")
}

export const libraryName = (entry: Pick<LibraryEntry, "nameBn" | "nameEn">, locale: Locale) => (locale === "bn" ? entry.nameBn : entry.nameEn)
export const valueLabel = (value: Pick<LibraryValue, "labelBn" | "labelEn">, locale: Locale) => (locale === "bn" ? value.labelBn : value.labelEn)
export const unitName = (unit: Pick<UnitEntry, "nameBn" | "nameEn">, locale: Locale) => (locale === "bn" ? unit.nameBn : unit.nameEn)
export const unitSymbol = (unit: Pick<UnitEntry, "symbolBn" | "symbolEn">, locale: Locale) => (locale === "bn" ? unit.symbolBn : unit.symbolEn)

/** The body of POST and PUT /admin/products. */
export function variantPayload(row: VariantRow, index: number) {
  void index
  return {
    id: row.id ?? undefined,
    sku: row.sku.trim() || undefined,
    barcode: row.barcode.trim() || null,
    price: row.price ?? 0,
    compareAtPrice: row.compareAtPrice,
    costPrice: row.costPrice,
    unitId: row.unitId ?? "",
    unitQuantity: row.unitQuantity ?? 1,
    // Only a new variant takes an opening balance; stock of a saved one changes through its own endpoint.
    stockQuantity: row.id ? undefined : (row.stockQuantity ?? 0),
    lowStockThreshold: row.lowStockThreshold ?? defaultLowStockThreshold,
    continueSelling: row.continueSelling,
    approximateWeight: row.approximateWeight,
    imageId: row.imageId,
    status: row.status,
    optionValues: row.optionValues,
  }
}
