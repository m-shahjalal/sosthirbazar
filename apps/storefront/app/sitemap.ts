import type { MetadataRoute } from "next";
import { fetchStorefrontCatalog } from "@/lib/storefront-api";
import { getSiteOrigin, sitemapUrls } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Home, categories, products and the policy pages, on the configured public origin. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await getSiteOrigin();
  if (!origin) return [];
  const catalog = await fetchStorefrontCatalog();
  return sitemapUrls({
    origin,
    categorySlugs: catalog?.categories.map((category) => category.slug) ?? [],
    productSlugs: catalog?.products.map((product) => product.slug) ?? [],
  }).map((url) => ({ url }));
}
