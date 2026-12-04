import { asc, eq, type SQL } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { categories, products, variants } from "../../../database/schema"
import { loadVariantTitles, variantLevelSql } from "../products/variants"
import { fromPaisa } from "../../../lib/money"

export const levelSql = variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)

export async function loadRows(db: Db, where: SQL | undefined, options: { orderBy?: SQL[]; limit?: number; offset?: number } = {}) {
  const query = db
    .select({
      variantId: variants.id,
      productId: variants.productId,
      productName: products.name,
      sku: variants.sku,
      barcode: variants.barcode,
      categoryName: categories.name,
      onHand: variants.stockQuantity,
      price: variants.price,
      lowStockThreshold: variants.lowStockThreshold,
      continueSelling: variants.continueSelling,
      level: levelSql,
      status: variants.status,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(where)
    .orderBy(...(options.orderBy ?? [asc(products.name), asc(variants.position)]))
  const rows = options.limit === undefined ? await query : await query.limit(options.limit).offset(options.offset ?? 0)
  const titles = await loadVariantTitles(db, rows.map((row) => row.variantId))
  return rows.map((row) => ({ ...row, price: fromPaisa(row.price), titleBn: titles.get(row.variantId)?.bn ?? "", titleEn: titles.get(row.variantId)?.en ?? "" }))
}
