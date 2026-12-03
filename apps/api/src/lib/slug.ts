import { z } from "@hono/zod-openapi"

/** Matches the CHECK on categories.slug and storefront_products.slug: lowercase, no spaces or / ? #. */
export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((slug) => slug === slug.toLowerCase() && !/[\s/?#]/.test(slug), "Use lowercase letters, digits and hyphens, no spaces")
