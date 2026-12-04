"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArrowRight } from "@tabler/icons-react";
import { lineFromCard, useCart } from "@/lib/cart-context";
import { LISTING_PAGE_SIZE, listingHref } from "@/lib/listing";
import { localText, type StorefrontProduct } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { HeroBanner } from "./hero-banner";
import { PromoBanners, UspBar } from "./home-sections";
import { ProductCard } from "./product-card";
import { ProductCarousel } from "./product-carousel";
import { RecentlyViewed } from "./saved-products";

/** Products shown in one home collection row; the rest is behind "View all" (the common 8 to 12 before a link). */
export const COLLECTION_ROW_MAX = 12;

interface StorefrontClientProps {
  initialProducts: StorefrontProduct[];
}

/**
 * Home page: hero, selling points, promo banners, the admin's collection rows (horizontal carousels, 12 each, then "View all"),
 * recently viewed, and a first page of all products with a button to the full listing. Browsing and filtering live on /products.
 */
export function StorefrontClient({ initialProducts }: StorefrontClientProps) {
  const { lang, s } = useStoreText();
  const router = useRouter();
  const { addItem, updateQuantity, getQuantity } = useCart();
  const settings = useStoreSettings();

  // Home collections from the admin, products looked up in the loaded catalog (the API already ordered and shuffled them).
  const collectionRows = React.useMemo(() => {
    const byId = new Map(initialProducts.map((product) => [product.id, product]));
    return settings.home.collections
      .map((row) => ({ ...row, products: row.productIds.map((id) => byId.get(id)).filter((p): p is StorefrontProduct => Boolean(p)) }))
      .filter((row) => row.products.length > 0);
  }, [settings.home.collections, initialProducts]);

  const featuredFirst = React.useMemo(
    () => [...initialProducts].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, LISTING_PAGE_SIZE),
    [initialProducts],
  );

  const card = (product: StorefrontProduct) => (
    <ProductCard product={product} quantity={getQuantity(product.defaultVariantId)} onAdd={(p) => addItem(lineFromCard(p), 1)} onUpdateQty={updateQuantity} />
  );
  const viewAll = "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline";

  return (
    <div id="top" className="flex flex-col">
      <main className="flex-1 pb-24 sm:pb-16">
        <HeroBanner onShowDeals={() => router.push(listingHref({ deals: true }))} />

        <UspBar />

        <PromoBanners />

        {collectionRows.map((row) => {
          const title = localText(row.title, lang);
          const description = row.description ? (lang === "en" ? row.description.en || row.description.bn : row.description.bn || row.description.en) : null;
          const href = listingHref({ collection: row.slug });
          return (
            <section key={row.id} aria-labelledby={`collection-${row.id}`} className="page-container mt-8 sm:mt-10">
              <header className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <h2 id={`collection-${row.id}`} className="text-xl font-extrabold leading-tight text-slate-900 sm:text-2xl lg:text-3xl">
                    {title}
                  </h2>
                  {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
                </div>
                <Link href={href} className={`${viewAll} shrink-0`} aria-label={fill(s.shell.viewAllIn, { name: title })}>
                  {s.shell.collectionAll}
                  <IconArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </Link>
              </header>
              <div className="mt-4">
                <ProductCarousel label={fill(s.shell.carouselLabel, { name: title })}>
                  {row.products.slice(0, COLLECTION_ROW_MAX).map((product) => (
                    <div key={product.id} className="w-44 shrink-0 snap-start sm:w-56">
                      {card(product)}
                    </div>
                  ))}
                  <div className="flex w-36 shrink-0 snap-start sm:w-44">
                    <Link
                      href={href}
                      className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4 text-center text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      <span className="grid size-11 place-items-center rounded-full bg-emerald-600 text-white">
                        <IconArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
                      </span>
                      {s.shell.collectionAll}
                    </Link>
                  </div>
                </ProductCarousel>
              </div>
            </section>
          );
        })}

        <RecentlyViewed className="page-container mt-8 sm:mt-10" />

        {featuredFirst.length > 0 ? (
          <section id="catalog" aria-labelledby="all-products" className="page-container mt-8 sm:mt-10">
            <header>
              <h2 id="all-products" className="text-xl font-extrabold leading-tight text-slate-900 sm:text-2xl lg:text-3xl">
                {s.shell.allProducts}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{s.shell.allProductsHint}</p>
            </header>
            <div className="mt-5 grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
              {featuredFirst.map((product) => (
                <React.Fragment key={product.id}>{card(product)}</React.Fragment>
              ))}
            </div>
            <div className="mt-8 flex justify-center">
              <Link
                href="/products"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                {s.shell.viewAllProducts}
                <IconArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
