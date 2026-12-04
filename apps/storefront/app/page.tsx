import { StorefrontClient } from "@/components/storefront-client";
import { fetchStorefrontCatalog } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const catalog = await fetchStorefrontCatalog();
  // Without the API there is nothing to order: variants, prices and stock all come from it.
  return <StorefrontClient initialProducts={catalog?.products ?? []} />;
}
