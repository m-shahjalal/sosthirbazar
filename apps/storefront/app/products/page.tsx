import type { Metadata } from "next";
import { ProductListing } from "@/components/ProductListing";
import { findCategory } from "@/lib/category-tree";
import { LISTING_PAGE_SIZE, parseListing } from "@/lib/listing";
import { getServerText } from "@/lib/server-lang";
import { fetchNavigation, fetchProductList, fetchStorefrontCatalog, fetchStorefrontSettings, localText } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

type Search = Record<string, string | string[] | undefined>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const state = parseListing(await searchParams);
  const { lang, s } = await getServerText();
  if (!state.category) return { title: s.shell.allProducts };
  const nav = await fetchNavigation();
  const found = findCategory(nav.categories, state.category);
  return { title: found ? localText(found.node.name, lang) : s.shell.allProducts };
}

/**
 * All products, a category (`?category=<slug>`, any depth) and search (`?q=`). The URL is the whole state: the API sorts, filters and
 * paginates, and every control on the page is a link or a form that writes the URL.
 */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const state = parseListing(await searchParams);
  const nav = await fetchNavigation();
  const collection = state.collection ? (await fetchStorefrontSettings()).home.collections.find((row) => row.slug === state.collection) : undefined;
  const found = state.category && !collection ? findCategory(nav.categories, state.category) : null;
  let slugs: string[] | undefined;
  if (collection) {
    // The API lists by slug, the collection holds ids: map them through the catalog (up to the API's 60).
    const byId = new Map((await fetchStorefrontCatalog())?.products.map((product) => [product.id, product.slug]));
    slugs = collection.productIds.map((id) => byId.get(id)).filter((slug): slug is string => Boolean(slug)).slice(0, 60);
  }
  // An unknown category or collection lists nothing rather than silently listing everything.
  const unknown = Boolean((state.category && !found && !collection) || (state.collection && !collection));
  const list = unknown ? null : slugs?.length === 0 ? null : await fetchProductList({ ...state, category: collection ? "" : state.category, slugs, pageSize: LISTING_PAGE_SIZE });
  return (
    <ProductListing
      categories={nav.categories}
      current={found ? { node: found.node, trail: found.trail } : null}
      collectionTitle={collection?.title ?? null}
      unknownCategory={unknown}
      products={list?.products ?? []}
      state={state}
      total={list?.total ?? 0}
      pageCount={list?.pageCount ?? 1}
    />
  );
}
