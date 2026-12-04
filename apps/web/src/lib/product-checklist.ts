import type { ImageItem, VariantRow } from "./variants"

/** The parts of the product form the pre-publish checklist and the storefront preview read. */
export interface ChecklistInput {
  name: string
  categoryId: string | null
  status: string | null
  variants: readonly Pick<VariantRow, "price" | "stockQuantity" | "status">[]
  images: readonly Pick<ImageItem, "id">[]
  seoTitle: string
  seoDescription: string
}

export type ChecklistKey = "name" | "price" | "image" | "category" | "stock" | "seo"

export interface ChecklistItem {
  key: ChecklistKey
  done: boolean
  /** Soft items are suggestions: they never count as a problem. */
  soft: boolean
}

export function productChecklist(input: ChecklistInput): ChecklistItem[] {
  const live = input.variants.filter((variant) => variant.status === "active")
  return [
    { key: "name", done: input.name.trim().length > 0, soft: false },
    { key: "price", done: live.length > 0 && live.every((variant) => variant.price !== null && variant.price > 0), soft: false },
    { key: "image", done: input.images.length > 0, soft: false },
    { key: "category", done: Boolean(input.categoryId), soft: false },
    { key: "stock", done: live.some((variant) => (variant.stockQuantity ?? 0) > 0), soft: false },
    { key: "seo", done: input.seoTitle.trim().length > 0 || input.seoDescription.trim().length > 0, soft: true },
  ]
}

/** An active product with no image still saves, but the storefront shows an empty tile: worth a warning. */
export const missingImageWarning = (input: Pick<ChecklistInput, "status" | "images">) => input.status === "active" && input.images.length === 0

export interface CardPreview {
  price: number | null
  compareAt: number | null
  discountPercent: number | null
  hasVariants: boolean
  unitId: string | null
  unitQuantity: number | null
}

/** What the storefront card shows: the lowest price of the live variants, its compare price and the discount badge. */
export function cardPreview(variants: readonly Pick<VariantRow, "price" | "compareAtPrice" | "status" | "unitId" | "unitQuantity">[]): CardPreview {
  const live = variants.filter((variant) => variant.status === "active")
  const priced = live.filter((variant) => variant.price !== null && variant.price > 0)
  const lowest = priced.reduce<(typeof priced)[number] | null>((best, variant) => (best === null || (variant.price ?? 0) < (best.price ?? 0) ? variant : best), null)
  const first = lowest ?? live[0] ?? null
  const price = lowest?.price ?? null
  const compareAt = lowest?.compareAtPrice && price !== null && lowest.compareAtPrice > price ? lowest.compareAtPrice : null
  return {
    price,
    compareAt,
    discountPercent: compareAt !== null && price !== null ? Math.round(((compareAt - price) / compareAt) * 100) : null,
    hasVariants: live.length > 1,
    unitId: first?.unitId ?? null,
    unitQuantity: first?.unitQuantity ?? null,
  }
}
