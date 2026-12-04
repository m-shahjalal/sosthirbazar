import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { ProductListing } from "@/components/product-listing";
import { findCategory } from "@/lib/category-tree";
import { LISTING_PAGE_SIZE, listingHref, pageRedirect, parseListing, type ListingState } from "@/lib/listing";
import { getServerText } from "@/lib/server-lang";
import { categoryHref } from "@/lib/category-tree";
import { getSiteOrigin } from "@/lib/site";
import { breadcrumbJsonLd } from "@/lib/structured-data";
import { fetchNavigation, fetchProductList, fetchStorefrontSettings, localText } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

type Search = Record<string, string | string[] | undefined>;

/** The category or collection the URL names; `unknown` when it names one that does not exist (it must not silently list everything). */
async function lookup(state: ListingState) {
  const [nav, settings] = await Promise.all([fetchNavigation(), state.collection ? fetchStorefrontSettings() : null]);
  const collection = settings?.home.collections.find((row) => row.slug === state.collection);
  const found = state.category && !collection ? findCategory(nav.categories, state.category) : null;
  const unknown = Boolean((state.category && !found && !collection) || (state.collection && !collection));
  return { nav, collection, found, unknown };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const state = parseListing(await searchParams);
  const { lang, s } = await getServerText();
  if (!state.category && !state.collection) return { title: s.shell.allProducts };
  const { collection, found, unknown } = await lookup(state);
  if (unknown) return { title: s.pages.categoryNotFound, robots: { index: false } };
  return { title: collection ? localText(collection.title, lang) : found ? localText(found.node.name, lang) : s.shell.allProducts };
}

/**
 * All products, a category (`?category=<slug>`, any depth) and search (`?q=`). The URL is the whole state: the API sorts, filters and
 * paginates, and every control on the page is a link or a form that writes the URL.
 */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = await searchParams;
  const state = parseListing(raw);
  const { nav, collection, found, unknown } = await lookup(state);
  const list = unknown ? null : await fetchProductList({ ...state, category: collection ? "" : state.category, pageSize: LISTING_PAGE_SIZE });
  // A page below 1 or past the last goes to the nearest page that exists instead of showing an empty list.
  const target = list ? pageRedirect(raw.page, list.pageCount) : raw.page === undefined ? null : pageRedirect(raw.page, 1);
  if (target !== null) redirect(listingHref({ ...state, page: target }));
  const { lang, s } = await getServerText();
  const origin = await getSiteOrigin();
  const crumbs = found
    ? [{ name: s.pages.home, href: "/" }, { name: s.shell.allProducts, href: "/products" }, ...found.trail.map((node) => ({ name: localText(node.name, lang), href: categoryHref(node.slug) }))]
    : null;
  return (
    <>
      {crumbs ? <JsonLd data={breadcrumbJsonLd(crumbs, origin)} /> : null}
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
    </>
  );
}
