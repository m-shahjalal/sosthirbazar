"use client";

import * as React from "react";
import {
  IconAdjustmentsHorizontal,
  IconCategory,
  IconDiscount2,
  IconPhoneCall,
} from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import {
  fetchStorefrontCatalog,
  type FilterFacet,
  formatBdt,
  type StorefrontCategory,
  type StorefrontProduct,
} from "@/lib/storefront-api";
import { lineFromCard } from "@/lib/cart-context";
import { fill, pick, useStoreText } from "@/lib/text";
import { useStoreSettings } from "@/lib/store-settings";
import { Header } from "./Header";
import { HeroBanner } from "./HeroBanner";
import { ProductCard } from "./ProductCard";

type SortOption = "featured" | "price-asc" | "price-desc" | "discount";

interface StorefrontClientProps {
  initialCategories: StorefrontCategory[];
  initialProducts: StorefrontProduct[];
  initialFacets?: FilterFacet[];
}

/** The same catalog call as the server page, made from the browser when a filter changes. */
const fetchStorefrontCatalogClient = fetchStorefrontCatalog;

export function StorefrontClient({
  initialCategories,
  initialProducts,
  initialFacets = [],
}: StorefrontClientProps) {
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  // Attribute filters are answered by the API (it counts per attribute), the rest is filtered here.
  const [picked, setPicked] = React.useState<string[]>([]);
  const [products, setProducts] = React.useState(initialProducts);
  const [facets, setFacets] = React.useState(initialFacets);
  const [loadingFilters, setLoadingFilters] = React.useState(false);
  const requested = React.useRef(0);

  function togglePick(attributeId: string, valueId: string) {
    const key = `${attributeId}:${valueId}`;
    const next = picked.includes(key) ? picked.filter((candidate) => candidate !== key) : [...picked, key];
    setPicked(next);
    const ticket = ++requested.current;
    setLoadingFilters(true);
    void fetchStorefrontCatalogClient(next).then((catalog) => {
      if (ticket !== requested.current) return;
      setLoadingFilters(false);
      if (catalog) {
        setProducts(catalog.products);
        setFacets(catalog.facets.attributes);
      }
    });
  }

  const { addItem, updateQuantity, getQuantity, cartCount, cartSubtotal, setCartOpen } =
    useCart();
  const settings = useStoreSettings();

  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [sortBy, setSortBy] = React.useState<SortOption>("featured");
  const [onlyDeals, setOnlyDeals] = React.useState(false);

  const filteredProducts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== "all" && p.categorySlug !== selectedCategory) {
        return false;
      }
      if (onlyDeals && (!p.compareAtPrice || p.compareAtPrice <= p.priceFrom)) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.shortDescription ?? ""} ${p.description ?? ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.priceFrom - b.priceFrom);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.priceFrom - a.priceFrom);
    }
    if (sortBy === "discount") {
      return [...list].sort(
        (a, b) =>
          (b.compareAtPrice ? b.compareAtPrice - b.priceFrom : 0) -
          (a.compareAtPrice ? a.compareAtPrice - a.priceFrom : 0)
      );
    }
    return [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }, [products, selectedCategory, searchQuery, sortBy, onlyDeals]);

  const handleShowDeals = () => {
    setOnlyDeals(true);
    setSelectedCategory("all");
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  const activeCategoryName =
    selectedCategory === "all"
      ? s.shell.allProducts
      : (initialCategories.find((c) => c.slug === selectedCategory)?.name ??
        s.shell.allProducts);

  return (
    <div id="top" className="flex min-h-screen flex-col">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        showSearch
      />

      <main className="flex-1 pb-24 sm:pb-16">
        <HeroBanner onShowDeals={handleShowDeals} />

        <section
          id="catalog"
          className="mx-auto mt-8 max-w-7xl px-4 sm:mt-10 sm:px-6"
        >
          {/* Category pills */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                selectedCategory === "all"
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50"
              }`}
            >
              <IconCategory className="h-4 w-4" />
              <span>{s.shell.allProducts}</span>
            </button>

            {initialCategories.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                    active
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50"
                  }`}
                >
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>

          {/* Toolbar */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {activeCategoryName}
              </h2>
              <p className="text-xs text-slate-500">
                {fill(s.shell.found, { count: filteredProducts.length.toLocaleString(locale) })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setOnlyDeals((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  onlyDeals
                    ? "border-amber-400 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <IconDiscount2 className="h-4 w-4 text-amber-500" />
                <span>{s.shell.dealsOnly}</span>
              </button>

              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
                <IconAdjustmentsHorizontal className="h-4 w-4 text-slate-400" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label={s.shell.sortLabel}
                  className="bg-transparent py-0.5 text-xs font-semibold text-slate-800 focus:outline-none"
                >
                  <option value="featured">{s.shell.sortFeatured}</option>
                  <option value="price-asc">{s.shell.sortPriceAsc}</option>
                  <option value="price-desc">{s.shell.sortPriceDesc}</option>
                  <option value="discount">{s.shell.sortDiscount}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Attribute filters */}
          {facets.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-start gap-x-6 gap-y-3 rounded-2xl border border-slate-200/80 bg-white p-4" aria-busy={loadingFilters}>
              {facets.map((facet) => (
                <fieldset key={facet.id} className="min-w-0">
                  <legend className="mb-1.5 text-xs font-bold text-slate-800">{pick(lang, facet.nameBn, facet.nameEn)}</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {facet.values.map((value) => {
                      const active = picked.includes(`${facet.id}:${value.id}`);
                      return (
                        <button
                          key={value.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => togglePick(facet.id, value.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                          }`}
                        >
                          <span>{pick(lang, value.labelBn, value.labelEn)}</span>
                          <span className={active ? "text-emerald-100" : "text-slate-400"}>{value.count.toLocaleString(locale)}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
              {picked.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPicked([]);
                    setProducts(initialProducts);
                    setFacets(initialFacets);
                    requested.current++;
                  }}
                  className="self-end text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {s.filters.clear}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <h3 className="text-base font-bold text-slate-900">
                {s.shell.noneFound}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {s.shell.noneHint}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  setSearchQuery("");
                  setOnlyDeals(false);
                }}
                className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {s.shell.showAll}
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantity={getQuantity(product.defaultVariantId)}
                  onAdd={(p) => addItem(lineFromCard(p), 1)}
                  onUpdateQty={updateQuantity}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Mobile Sticky Cart Bar */}
      {cartCount > 0 ? (
        <div className="fixed right-4 bottom-4 left-4 z-30 md:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/25"
          >
            <span>
              {fill(s.shell.cartBar, { count: cartCount.toLocaleString(locale) })}
            </span>
            <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold">
              {formatBdt(cartSubtotal, lang)} • {s.shell.viewCart}
            </span>
          </button>
        </div>
      ) : null}

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
          <div>
            <div className="flex items-center">
              <img
                src="/logo.png"
                alt={settings.storeName}
                className="h-12 w-auto object-contain"
              />
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
              {s.shell.footerAbout}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900">{s.shell.footerCategories}</h4>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600">
              {initialCategories.slice(0, 4).map((c) => (
                <li key={c.id}>{c.name}</li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900">{s.shell.footerContact}</h4>
            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600">
              <IconPhoneCall className="h-4 w-4 text-emerald-600" />
              <span>{fill(s.shell.hotline, { number: settings.hotline })}</span>
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              {s.shell.footerDelivery}
            </p>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
          {fill(s.shell.copyright, { year: (2026).toLocaleString(locale, { useGrouping: false }), name: settings.storeName })}
        </div>
      </footer>
    </div>
  );
}
