/** The product as GET /admin/products/:id returns it. */

export interface ProductStorefront {
  id: string
  slug: string
  status: "draft" | "published" | "archived"
  isFeatured: boolean
  seoTitle: string | null
  seoDescription: string | null
  seoKeywords: string | null
  ogTitle: string | null
  ogDescription: string | null
  ogImage: string | null
}

export interface ProductVariant {
  id: string
  sku: string
  barcode: string | null
  price: number
  compareAtPrice: number | null
  costPrice: number | null
  unitId: string
  unitQuantity: number
  stockQuantity: number
  lowStockThreshold: number
  continueSelling: boolean
  approximateWeight: boolean
  imageId: string | null
  status: "active" | "archived"
  titleBn: string
  titleEn: string
  optionValues: { optionId: string; valueId: string }[]
  orderCount: number
}

export interface ProductDetail {
  id: string
  name: string
  description: string | null
  categoryId: string
  categoryName: string
  status: string
  sku: string | null
  variantCount: number
  options: { optionId: string; nameBn: string; nameEn: string; valueIds: string[] }[]
  variants: ProductVariant[]
  storefront: ProductStorefront | null
  priceMin: number
  priceMax: number
  stockTotal: number
  attributes: { attributeId: string; valueId: string }[]
  images: { id: string; url: string; altText: string | null; isPrimary: boolean }[]
}

/** GET /admin/products/:id/summary */
export interface ProductSummary {
  days: number
  sold: { units: number; revenue: number; orders: number; cost: number | null; marginPercent: number | null }
  daily: { date: string; units: number; revenue: number }[]
  stock: { onHand: number; retailValue: number; costValue: number | null }
  categoryTrail: { id: string; name: string }[]
  recentOrders: { id: string; orderNumber: string; orderStatus: string; customerName: string; quantity: number; amount: number; placedAt: string }[]
}

/** The variant's own title in the language, then its SKU, so a single variant product still has a label. */
export function variantLabel(variant: Pick<ProductVariant, "titleBn" | "titleEn" | "sku">, lang: string): string {
  return (lang === "bn" ? variant.titleBn || variant.titleEn : variant.titleEn || variant.titleBn) || variant.sku
}
