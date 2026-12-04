"use client";

import * as React from "react";
import { lineFromCard, useCart } from "@/lib/cart-context";
import { orderBySlugs } from "@/lib/saved-list";
import { useRecentSlugs, useWishlist } from "@/lib/saved-store";
import { fetchProductList, type StorefrontProduct } from "@/lib/storefront-api";
import { useStoreText } from "@/lib/text";
import { ProductCard } from "./product-card";

/** Fresh cards (price, stock) for the saved slugs, in saved order. Slugs no longer sold are dropped. */
function useSavedCards(slugs: string[]) {
  const key = slugs.join(",");
  const [state, setState] = React.useState<{ key: string; cards: StorefrontProduct[]; failed: boolean } | null>(null);
  React.useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetchProductList({ slugs: key.split(","), pageSize: 60 }).then((list) => {
      if (!cancelled) setState({ key, cards: orderBySlugs(list?.products ?? [], key.split(",")), failed: list === null });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  if (!key) return { cards: [] as StorefrontProduct[], loading: false, failed: false };
  const ready = state?.key === key;
  return { cards: ready ? state.cards : [], loading: !ready, failed: ready && state.failed };
}

const grid = "grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5";

function Cards({ cards }: { cards: StorefrontProduct[] }) {
  const { addItem, updateQuantity, getQuantity } = useCart();
  return (
    <div className={grid}>
      {cards.map((product) => (
        <ProductCard key={product.id} product={product} quantity={getQuantity(product.defaultVariantId)} onAdd={(p) => addItem(lineFromCard(p), 1)} onUpdateQty={updateQuantity} />
      ))}
    </div>
  );
}

/** "Recently viewed" strip for the home page and the product page. Renders nothing until there is something to show. */
export function RecentlyViewed({ exclude, className = "" }: { exclude?: string; className?: string }) {
  const { s } = useStoreText();
  const slugs = useRecentSlugs().filter((slug) => slug !== exclude).slice(0, 8);
  const { cards } = useSavedCards(slugs);
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="recent-heading" className={className}>
      <h2 id="recent-heading" className="mb-5 text-xl font-bold text-slate-900">
        {s.saved.recent}
      </h2>
      <Cards cards={cards} />
    </section>
  );
}

/** The wishlist page body. */
export function WishlistPageClient() {
  const { s } = useStoreText();
  const { slugs } = useWishlist();
  const { cards, loading } = useSavedCards(slugs);
  return (
    <main id="main" className="flex-1 pb-24 sm:pb-16">
      <div className="page-container pt-4 sm:pt-6">
        <h1 className="border-b border-slate-200 pb-4 text-h1 font-bold text-slate-900">{s.saved.wishlist}</h1>
        {slugs.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <h2 className="text-base font-bold text-slate-900">{s.saved.emptyTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{s.saved.emptyHint}</p>
          </div>
        ) : loading ? (
          <p role="status" className="mt-8 text-sm text-slate-600">
            {s.filters.loading}
          </p>
        ) : (
          <div className="mt-6">
            {cards.length < slugs.length ? <p className="mb-4 text-sm text-amber-800">{s.saved.unavailable}</p> : null}
            <Cards cards={cards} />
          </div>
        )}
      </div>
    </main>
  );
}
