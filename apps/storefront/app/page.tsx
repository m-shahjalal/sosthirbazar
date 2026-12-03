import { StorefrontClient } from "@/components/StorefrontClient";
import { CATEGORIES } from "@/data/catalog";
import {
  fetchStorefrontCatalog,
  type StorefrontCategory,
  type StorefrontProduct,
} from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

function getFallbackCategories(): StorefrontCategory[] {
  return CATEGORIES.filter((c) => c.id !== "all").map((c, idx) => ({
    id: c.id,
    name: c.name,
    slug: c.id,
    description: null,
    coverImage: null,
    sortOrder: idx + 1,
  }));
}

export default async function HomePage() {
  const catalog = await fetchStorefrontCatalog();

  const categories = catalog?.categories ?? getFallbackCategories();
  // Without the API there is nothing to order: variants, prices and stock all come from it.
  const products: StorefrontProduct[] = catalog?.products ?? [];

  return (
    <StorefrontClient
      initialCategories={categories}
      initialProducts={products}
      initialFacets={catalog?.facets.attributes ?? []}
    />
  );
}
