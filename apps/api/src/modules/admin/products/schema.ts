import { z } from "@hono/zod-openapi"

import { variantStatuses } from "../../../database/schema"
import { facetParam, listParams } from "../../../lib/list"
import { takaAmount, takaPositive } from "../../../lib/money"
import { slugSchema } from "../../../lib/slug"

export const optionValueRef = z.object({ optionId: z.string(), valueId: z.string() })

export const variantSchema = z.object({
  id: z.string(),
  sku: z.string(),
  barcode: z.string().nullable(),
  price: z.number(),
  compareAtPrice: z.number().nullable(),
  costPrice: z.number().nullable(),
  unitId: z.string(),
  unitQuantity: z.number(),
  stockQuantity: z.number(),
  lowStockThreshold: z.number(),
  continueSelling: z.boolean(),
  approximateWeight: z.boolean(),
  imageId: z.string().nullable(),
  status: z.enum(variantStatuses),
  position: z.number(),
  titleBn: z.string(),
  titleEn: z.string(),
  optionValues: z.array(optionValueRef),
  /** Lines of orders that used this variant: such a variant is archived, never deleted. */
  orderCount: z.number(),
})

export const imageSchema = z.object({
  id: z.string(),
  url: z.string(),
  altText: z.string().nullable(),
  sortOrder: z.number(),
  isPrimary: z.boolean(),
})

export const storefrontSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    status: z.string(),
    isFeatured: z.boolean(),
    seoTitle: z.string().nullable(),
    seoDescription: z.string().nullable(),
    seoKeywords: z.string().nullable(),
    ogTitle: z.string().nullable(),
    ogDescription: z.string().nullable(),
    ogImage: z.string().nullable(),
  })
  .nullable()

export const productRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  categoryId: z.string(),
  categoryName: z.string(),
  status: z.string(),
  imageUrl: z.string().nullable(),
  sku: z.string().nullable(),
  variantCount: z.number(),
  priceMin: z.number(),
  priceMax: z.number(),
  stockTotal: z.number(),
  stockLevel: z.enum(["in", "low", "out"]),
  storefront: storefrontSchema,
})

export const productDetailSchema = productRowSchema.extend({
  options: z.array(z.object({ optionId: z.string(), nameBn: z.string(), nameEn: z.string(), valueIds: z.array(z.string()) })),
  variants: z.array(variantSchema),
  attributes: z.array(z.object({ attributeId: z.string(), valueId: z.string() })),
  images: z.array(imageSchema),
})

export const variantBody = z.object({
  id: z.string().optional(),
  sku: z.string().trim().max(64).optional(),
  barcode: z.string().trim().max(64).nullable().optional(),
  price: takaPositive,
  compareAtPrice: takaPositive.nullable().optional(),
  costPrice: takaAmount.nullable().optional(),
  unitId: z.string().min(1),
  unitQuantity: z.number().positive().max(1_000_000),
  /** Opening stock of a new variant; ignored for existing variants (stock changes have their own endpoint). */
  stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
  /** Low stock at or below this many units; omitted on an existing variant keeps the stored value, new variants get 10. */
  lowStockThreshold: z.number().int().min(0).max(1_000_000).optional(),
  continueSelling: z.boolean().default(false),
  approximateWeight: z.boolean().default(false),
  imageId: z.string().nullable().optional(),
  status: z.enum(variantStatuses).default("active"),
  optionValues: z.array(optionValueRef).max(10).default([]),
})

export const storefrontBody = z.object({
  slug: slugSchema.optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
  isFeatured: z.boolean().optional(),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDescription: z.string().max(500).nullable().optional(),
  seoKeywords: z.string().max(500).nullable().optional(),
  ogTitle: z.string().nullable().optional(),
  ogDescription: z.string().nullable().optional(),
  ogImage: z.string().nullable().optional(),
})

export const productBody = z.object({
  name: z.string().trim().min(1).max(200),
  categoryId: z.string().optional(),
  description: z.string().nullable().optional(),
  status: z.enum(["active", "draft", "archived"]).optional(),
  options: z.array(z.object({ optionId: z.string(), valueIds: z.array(z.string()).min(1).max(200) })).max(10).default([]),
  variants: z.array(variantBody).min(1).max(200),
  attributes: z.array(z.object({ attributeId: z.string(), valueId: z.string() })).max(50).default([]),
  /** When omitted the images are left alone. New images carry a client generated id so variants can point at them. */
  images: z
    .array(z.object({ id: z.string().min(1).max(64), url: z.string().min(1).max(500), altText: z.string().max(200).nullable().optional(), isPrimary: z.boolean().default(false) }))
    .max(30)
    .optional(),
  storefront: storefrontBody.optional(),
})

export type ProductBody = z.infer<typeof productBody>

export const productListQuery = z.object({
  ...listParams,
  status: facetParam("Product statuses, comma separated"),
  category: facetParam("Category ids, comma separated"),
  level: facetParam("Stock levels: in, low, out"),
  storefront: facetParam("Storefront states: published, draft, archived, none"),
})

export type ProductListQuery = z.infer<typeof productListQuery>
