import type { SQLiteColumn } from "drizzle-orm/sqlite-core"
import { and, eq, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { attributeValues, options, optionValues, storefrontProducts, units, variants } from "../../../database/schema"
import { BadRequestError, ConflictError } from "../../../lib/app-errors"
import { maxVariantsPerProduct, type VariantSetError } from "./variants"
import type { ProductBody } from "./schema"

/** Storefront slug that keeps Bangla letters, with a short suffix when taken. */
export async function uniqueStorefrontSlug(db: Db, name: string) {
  const base =
    name
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "product"
  const taken = await db.select({ id: storefrontProducts.id }).from(storefrontProducts).where(eq(storefrontProducts.slug, base)).get()
  return taken ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base
}

// ─── Writing ───────────────────────────────────────────────────────────────

export const variantMessages: Record<VariantSetError, string> = {
  too_many_options: "A product can have at most 3 options",
  duplicate_option: "An option is used twice",
  option_without_values: "Every option needs at least one value",
  too_many_variants: `A product can have at most ${maxVariantsPerProduct} variants`,
  no_variants: "A product needs at least one variant",
  default_variant_only: "A product without options has exactly one variant",
  missing_option_value: "Every variant needs one value for each option",
  value_not_selected: "A variant uses a value that is not selected for the product",
  duplicate_combination: "Two variants have the same combination of option values",
  duplicate_sku: "Two variants have the same SKU",
  duplicate_barcode: "Two variants have the same barcode",
}

/** `column in (ids)` through json_each: no 100 bound parameter limit, one parameter however long the list. */
export const inJson = (column: SQLiteColumn, ids: readonly string[]) => sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`

/** Everything one save needs from the database, read before the batch (the batch re-checks through constraints). */
export async function validateAgainstDatabase(db: Db, body: ProductBody, merged: ProductBody["variants"]) {
  const unitIds = [...new Set(merged.map((variant) => variant.unitId))]
  const optionIds = body.options.map((option) => option.optionId)
  const valueIds = [...new Set(body.options.flatMap((option) => option.valueIds))]
  const [unitRows, optionRows, valueRows, attributeRows] = await Promise.all([
    db.select({ id: units.id, status: units.status }).from(units).where(inJson(units.id, unitIds)),
    db.select({ id: options.id }).from(options).where(inJson(options.id, optionIds)),
    db.select({ id: optionValues.id, optionId: optionValues.optionId }).from(optionValues).where(inJson(optionValues.id, valueIds)),
    db
      .select({ attributeId: attributeValues.attributeId, id: attributeValues.id })
      .from(attributeValues)
      .where(inJson(attributeValues.id, body.attributes.map((attribute) => attribute.valueId))),
  ])
  for (const [index, variant] of merged.entries()) {
    if (!unitRows.some((unit) => unit.id === variant.unitId)) throw new BadRequestError("Unknown unit", "UNIT_UNKNOWN", { variantIndex: index })
  }
  if (optionRows.length !== new Set(optionIds).size) throw new BadRequestError("Unknown option", "OPTION_UNKNOWN")
  for (const option of body.options) {
    for (const valueId of option.valueIds) {
      if (!valueRows.some((value) => value.id === valueId && value.optionId === option.optionId)) {
        throw new BadRequestError("Unknown option value", "OPTION_VALUE_UNKNOWN")
      }
    }
  }
  const seenAttributes = new Set<string>()
  for (const attribute of body.attributes) {
    if (seenAttributes.has(attribute.attributeId)) throw new BadRequestError("An attribute has one value per product", "ATTRIBUTE_DUPLICATE")
    seenAttributes.add(attribute.attributeId)
    if (!attributeRows.some((value) => value.id === attribute.valueId && value.attributeId === attribute.attributeId)) {
      throw new BadRequestError("Unknown attribute value", "ATTRIBUTE_VALUE_UNKNOWN")
    }
  }
}

export async function assertCodesFree(db: Db, rows: { id?: string | undefined; sku: string; barcode: string | null }[]) {
  const skus = rows.map((row) => row.sku.toLowerCase())
  const barcodes = rows.flatMap((row) => (row.barcode ? [row.barcode.toLowerCase()] : []))
  const own = rows.flatMap((row) => (row.id ? [row.id] : []))
  const taken = await db
    .select({ id: variants.id, sku: variants.sku, barcode: variants.barcode })
    .from(variants)
    .where(
      and(
        sql`(lower(${variants.sku}) in (select value from json_each(${JSON.stringify(skus)})) or lower(coalesce(${variants.barcode}, '')) in (select value from json_each(${JSON.stringify(barcodes)})))`,
        sql`${variants.id} not in (select value from json_each(${JSON.stringify(own)}))`,
      ),
    )
  for (const [index, row] of rows.entries()) {
    const sku = taken.find((other) => other.sku.toLowerCase() === row.sku.toLowerCase())
    if (sku) throw new ConflictError(`SKU "${row.sku}" is already in use`, "SKU_TAKEN", { variantIndex: index, field: "sku" })
    const barcode = row.barcode ? taken.find((other) => other.barcode?.toLowerCase() === row.barcode?.toLowerCase()) : undefined
    if (barcode) throw new ConflictError(`Barcode "${row.barcode}" is already in use`, "BARCODE_TAKEN", { variantIndex: index, field: "barcode" })
  }
}

export const generateSku = () => `SKU-${crypto.randomUUID().slice(0, 8).toUpperCase()}`

export const field = (name: string) => sql.raw(`json_extract(value, '$.${name}')`)
