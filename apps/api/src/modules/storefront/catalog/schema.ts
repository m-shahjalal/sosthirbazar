import { createRoute, z } from "@hono/zod-openapi"


const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  coverImage: z.string().nullable(),
  sortOrder: z.number(),
})

const deliveryZoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  deliveryFee: z.number(),
  freeDeliveryThreshold: z.number(),
  estimatedMinutes: z.number(),
})

export const storefrontProductSchema = z.object({
  id: z.string(),
  productId: z.string(),
  slug: z.string(),
  name: z.string(),
  shortDescription: z.string().nullable(),
  description: z.string().nullable(),
  categoryId: z.string(),
  categoryName: z.string(),
  categorySlug: z.string(),
  /** The lowest price among the product's live variants. */
  priceFrom: z.number(),
  /** Compare-at price of the default variant (the first live one), when it is higher than its price. */
  compareAtPrice: z.number().nullable(),
  currency: z.string(),
  /** The default variant: what a card adds to the cart when the product has no choices. */
  defaultVariantId: z.string(),
  defaultUnitLabelBn: z.string(),
  defaultUnitLabelEn: z.string(),
  hasVariants: z.boolean(),
  inStock: z.boolean(),
  isOrganic: z.boolean(),
  isFeatured: z.boolean(),
  primaryImage: z.string().nullable(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  ogTitle: z.string().nullable(),
  ogDescription: z.string().nullable(),
  ogImage: z.string().nullable(),
})

const filterFacetSchema = z.object({
  id: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  values: z.array(z.object({ id: z.string(), labelBn: z.string(), labelEn: z.string(), count: z.number() })),
})

const storefrontVariantSchema = z.object({
  id: z.string(),
  sku: z.string(),
  titleBn: z.string(),
  titleEn: z.string(),
  price: z.number(),
  compareAtPrice: z.number().nullable(),
  unitLabelBn: z.string(),
  unitLabelEn: z.string(),
  inStock: z.boolean(),
  approximateWeight: z.boolean(),
  continueSelling: z.boolean(),
  /** Units on hand (never negative); the page uses it for "only N left". */
  stockQuantity: z.number(),
  imageId: z.string().nullable(),
  imageUrl: z.string().nullable(),
  optionValues: z.array(z.object({ optionId: z.string(), valueId: z.string() })),
})

export const getCatalogRoute = createRoute({
  method: "get",
  path: "/catalog",
  tags: ["Storefront"],
  request: {
    query: z.object({
      category: z.string().optional(),
      q: z.string().optional(),
      deals: z.enum(["true", "false"]).optional(),
      sort: z
        .enum(["featured", "price_asc", "price_desc", "discount"])
        .optional(),
      attr: z
        .string()
        .max(1000)
        .optional()
        .openapi({ description: "Attribute filters: attributeId:valueId pairs, comma separated. Values of one attribute match any, attributes match all." }),
    }),
  },
  responses: {
    200: {
      description: "Published storefront catalog",
      content: {
        "application/json": {
          schema: z.object({
            categories: z.array(categorySchema),
            deliveryZones: z.array(deliveryZoneSchema),
            products: z.array(storefrontProductSchema),
            facets: z.object({ attributes: z.array(filterFacetSchema) }),
          }),
        },
      },
    },
  },
})

export const getProductListRoute = createRoute({
  method: "get",
  path: "/products",
  tags: ["Storefront"],
  request: {
    query: z.object({
      category: z.string().max(200).optional().openapi({ description: "Category slug; products of its descendants are included" }),
      q: z.string().trim().max(100).optional().openapi({ description: "Search words (name, SKU, category); Bangla nukta spellings match either way" }),
      deals: z.enum(["true", "false"]).optional(),
      price_min: z.coerce.number().min(0).max(10_000_000).optional().openapi({ description: "Lowest price in BDT (the lowest live variant price counts)" }),
      price_max: z.coerce.number().min(0).max(10_000_000).optional().openapi({ description: "Highest price in BDT (the lowest live variant price counts)" }),
      in_stock: z.enum(["1"]).optional().openapi({ description: "1 for products with a variant in stock" }),
      collection: z.string().max(200).optional().openapi({ description: "Collection slug; only products in that active collection" }),
      slugs: z.string().max(2000).optional().openapi({ description: "Only these product slugs, comma separated (wishlist, recently viewed). Up to 60." }),
      sort: z.enum(["featured", "price_asc", "price_desc", "discount"]).optional(),
      page: z.coerce.number().int().min(1).max(10_000).default(1),
      pageSize: z.coerce.number().int().min(1).max(60).default(24),
    }),
  },
  responses: {
    200: {
      description: "One page of published products",
      content: {
        "application/json": {
          schema: z.object({
            products: z.array(storefrontProductSchema),
            total: z.number(),
            page: z.number(),
            pageSize: z.number(),
            pageCount: z.number(),
          }),
        },
      },
    },
  },
})

export const getProductDetailRoute = createRoute({
  method: "get",
  path: "/products/{slug}",
  tags: ["Storefront"],
  request: {
    params: z.object({
      slug: z.string(),
    }),
  },
  responses: {
    200: {
      description: "Storefront product detail",
      content: {
        "application/json": {
          schema: z.object({
            product: storefrontProductSchema.extend({
              images: z.array(
                z.object({
                  id: z.string(),
                  url: z.string(),
                  altText: z.string().nullable(),
                  isPrimary: z.boolean(),
                })
              ),
              options: z.array(
                z.object({
                  id: z.string(),
                  nameBn: z.string(),
                  nameEn: z.string(),
                  values: z.array(z.object({ id: z.string(), labelBn: z.string(), labelEn: z.string() })),
                }),
              ),
              variants: z.array(storefrontVariantSchema),
              attributes: z.array(
                z.object({ id: z.string(), nameBn: z.string(), nameEn: z.string(), valueId: z.string(), labelBn: z.string(), labelEn: z.string() }),
              ),
              seoKeywords: z.string().nullable(),
              canonicalUrl: z.string().nullable(),
            }),
            relatedProducts: z.array(storefrontProductSchema),
          }),
        },
      },
    },
  },
})
