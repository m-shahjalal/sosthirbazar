"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconAdjustmentsHorizontal,
  IconCheck,
  IconChevronRight,
  IconDiscount2,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { lineFromCard, useCart } from "@/lib/cart-context";
import { track } from "@/lib/tracking";
import { toCrumbs } from "@/lib/category-tree";
import {
  activeFilters,
  LISTING_PATH,
  LISTING_SORTS,
  listingHref,
  parsePrice,
  pageWindow,
  type ListingSort,
  type ListingState,
} from "@/lib/listing";
import {
  formatBdt,
  localText,
  type BilingualText,
  type NavCategory,
  type StorefrontProduct,
} from "@/lib/storefront-api";
import { fill, useStoreText } from "@/lib/text";
import { ProductCard } from "./product-card";

interface ProductListingProps {
  categories: NavCategory[];
  current: { node: NavCategory; trail: NavCategory[] } | null;
  /** Title of the home collection being listed, if any. */
  collectionTitle: BilingualText | null;
  unknownCategory: boolean;
  products: StorefrontProduct[];
  state: ListingState;
  total: number;
  pageCount: number;
}

const pageLink =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50";

/**
 * The product listing. Same model as the Belmonte catalogue: the URL holds every filter (category, search, sort, deals, page), so
 * a reload, a shared link and the back button all land on the same results. Wide screens get a filter sidebar, phones a filter
 * drawer behind one button; active filters show as removable chips with a "clear all".
 */
export function ProductListing({
  categories,
  current,
  collectionTitle,
  unknownCategory,
  products,
  state,
  total,
  pageCount,
}: ProductListingProps) {
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const { addItem, updateQuantity, getQuantity } = useCart();
  const router = useRouter();
  const [drawer, setDrawer] = React.useState(false);
  const trail = current?.trail ?? [];
  const filterCount = activeFilters(state);
  const here = listingHref(state);

  // A search is reported once per query, however the shopper then sorts or pages.
  const searchedQuery = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!state.q || searchedQuery.current === state.q) return;
    searchedQuery.current = state.q;
    track("Search", { searchString: state.q });
  }, [state.q]);

  // Any change of the URL (a link in the drawer was followed) closes the drawer.
  React.useEffect(() => setDrawer(false), [here]);

  const sortLabels: Record<ListingSort, string> = {
    featured: s.shell.sortFeatured,
    price_asc: s.shell.sortPriceAsc,
    price_desc: s.shell.sortPriceDesc,
    discount: s.shell.sortDiscount,
  };
  const heading = state.q
    ? fill(s.pages.searchResults, { query: state.q })
    : collectionTitle
      ? localText(collectionTitle, lang)
      : current
        ? localText(current.node.name, lang)
        : s.shell.allProducts;
  const crumbs = toCrumbs(trail);

  // Quick chips: children of the current category, or its siblings on a leaf; top-level categories on the all products page.
  const parent = trail.length > 1 ? trail[trail.length - 2] : null;
  const chipSource = !current
    ? categories
    : current.node.children.length > 0
      ? current.node.children
      : (parent?.children ?? []);

  const chips: { key: string; label: string; href: string }[] = [];
  if (current)
    chips.push({
      key: "category",
      label: localText(current.node.name, lang),
      href: listingHref({ ...state, category: "", page: 1 }),
    });
  if (collectionTitle)
    chips.push({
      key: "collection",
      label: localText(collectionTitle, lang),
      href: listingHref({ ...state, collection: "", page: 1 }),
    });
  if (state.q)
    chips.push({
      key: "q",
      label: fill(s.filters.searchChip, { query: state.q }),
      href: listingHref({ ...state, q: "", page: 1 }),
    });
  if (state.deals)
    chips.push({
      key: "deals",
      label: s.shell.dealsOnly,
      href: listingHref({ ...state, deals: false, page: 1 }),
    });

  if (state.priceMin !== null || state.priceMax !== null) {
    const range =
      state.priceMin !== null && state.priceMax !== null
        ? `${formatBdt(state.priceMin, lang)} - ${formatBdt(state.priceMax, lang)}`
        : state.priceMin !== null
          ? fill(s.filters.priceFrom, { min: formatBdt(state.priceMin, lang) })
          : fill(s.filters.priceUpTo, {
              max: formatBdt(state.priceMax ?? 0, lang),
            });
    chips.push({
      key: "price",
      label: fill(s.filters.priceChip, { range }),
      href: listingHref({ ...state, priceMin: null, priceMax: null, page: 1 }),
    });
  }
  if (state.inStock)
    chips.push({
      key: "inStock",
      label: s.filters.inStockOnly,
      href: listingHref({ ...state, inStock: false, page: 1 }),
    });

  const panel = (
    <FilterPanel categories={categories} trail={trail} state={state} />
  );

  return (
    <div className="flex-1 pb-24 sm:pb-16">
      <div className="page-container pt-4 sm:pt-6">
        <nav aria-label={s.pages.breadcrumb}>
          <ol className="flex flex-wrap items-center gap-1 text-sm text-slate-600">
            <li>
              <Link
                href="/"
                className="inline-flex min-h-8 items-center hover:text-emerald-700 hover:underline"
              >
                {s.pages.home}
              </Link>
            </li>
            <li aria-hidden="true">
              <IconChevronRight className="h-4 w-4 rtl:rotate-180" />
            </li>
            <li>
              {crumbs.length > 0 || state.q ? (
                <Link
                  href={LISTING_PATH}
                  className="inline-flex min-h-8 items-center hover:text-emerald-700 hover:underline"
                >
                  {s.shell.allProducts}
                </Link>
              ) : (
                <span
                  aria-current="page"
                  className="font-semibold text-slate-900"
                >
                  {s.shell.allProducts}
                </span>
              )}
            </li>
            {crumbs.map((crumb, index) => (
              <React.Fragment key={crumb.href}>
                <li aria-hidden="true">
                  <IconChevronRight className="h-4 w-4 rtl:rotate-180" />
                </li>
                <li>
                  {index === crumbs.length - 1 && !state.q ? (
                    <span
                      aria-current="page"
                      className="font-semibold text-slate-900"
                    >
                      {localText(crumb.name, lang)}
                    </span>
                  ) : (
                    <Link
                      href={crumb.href}
                      className="inline-flex min-h-8 items-center hover:text-emerald-700 hover:underline"
                    >
                      {localText(crumb.name, lang)}
                    </Link>
                  )}
                </li>
              </React.Fragment>
            ))}
          </ol>
        </nav>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="min-w-0">
            <h1 className="text-h1 font-bold text-slate-900">
              {unknownCategory ? s.pages.categoryNotFound : heading}
            </h1>
            {products.length > 0 ? (
              <p
                aria-live="polite"
                className="text-sm leading-relaxed text-slate-600"
              >
                {fill(s.shell.found, { count: total.toLocaleString(locale) })}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-haspopup="dialog"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 lg:hidden"
            >
              <IconAdjustmentsHorizontal
                className="h-4 w-4"
                aria-hidden="true"
              />
              {filterCount > 0
                ? fill(s.filters.openCount, {
                    count: filterCount.toLocaleString(locale),
                  })
                : s.filters.open}
            </button>
            <select
              value={state.sort}
              onChange={(event) =>
                router.push(
                  listingHref({
                    ...state,
                    sort: event.target.value as ListingSort,
                    page: 1,
                  }),
                )
              }
              aria-label={s.shell.sortLabel}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              {LISTING_SORTS.map((value) => (
                <option key={value} value={value}>
                  {sortLabels[value]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {chips.length > 0 ? (
          <ul
            aria-label={s.filters.active}
            className="mt-4 flex flex-wrap items-center gap-2"
          >
            {chips.map((chip) => (
              <li key={chip.key}>
                <Link
                  href={chip.href}
                  aria-label={fill(s.filters.remove, { name: chip.label })}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 ps-3.5 pe-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  {chip.label}
                  <IconX className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
            <li>
              <Link
                href={LISTING_PATH}
                className="inline-flex min-h-9 items-center px-2 text-sm font-semibold text-slate-700 underline-offset-2 hover:text-emerald-700 hover:underline"
              >
                {s.filters.clearAll}
              </Link>
            </li>
          </ul>
        ) : null}

        <div className="mt-5 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-8">
          <aside
            aria-label={s.filters.title}
            className="sticky top-28 hidden max-h-[calc(100vh-8rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 lg:block"
          >
            {panel}
          </aside>

          <div className="min-w-0">
            {chipSource.length > 0 && !unknownCategory ? (
              <ul
                aria-label={s.pages.subcategories}
                className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 lg:hidden"
              >
                {chipSource.map((child) => {
                  const active = child.slug === state.category;
                  return (
                    <li key={child.id} className="shrink-0">
                      <Link
                        href={listingHref({
                          ...state,
                          category: child.slug,
                          collection: "",
                          page: 1,
                        })}
                        aria-current={active ? "true" : undefined}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
                          active
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
                        }`}
                      >
                        {localText(child.name, lang)}
                        <span
                          className={`text-xs font-medium ${active ? "text-emerald-100" : "text-slate-500"}`}
                        >
                          {child.productCount.toLocaleString(locale)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {products.length === 0 ? (
              <div className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                {unknownCategory ? null : (
                  <h2 className="text-base font-bold leading-[1.35] text-slate-900">
                    {s.shell.noneFound}
                  </h2>
                )}
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {unknownCategory
                    ? s.pages.categoryNotFoundHint
                    : filterCount > 0
                      ? s.shell.noneHint
                      : s.pages.emptyCategory}
                </p>
                <Link
                  href={LISTING_PATH}
                  className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  {s.shell.showAll}
                </Link>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 xl:grid-cols-4">
                {products.map((product) => (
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

            {pageCount > 1 ? (
              <nav
                aria-label={s.pages.pagination}
                className="mt-8 flex flex-wrap items-center justify-center gap-2"
              >
                {state.page > 1 ? (
                  <Link
                    href={listingHref({ ...state, page: state.page - 1 })}
                    rel="prev"
                    className={pageLink}
                  >
                    {s.pages.previous}
                  </Link>
                ) : null}
                {pageWindow(state.page, pageCount).map((n, index) =>
                  n === null ? (
                    <span
                      key={`gap-${index}`}
                      aria-hidden="true"
                      className="px-1 text-slate-400"
                    >
                      ...
                    </span>
                  ) : (
                    <Link
                      key={n}
                      href={listingHref({ ...state, page: n })}
                      aria-current={n === state.page ? "page" : undefined}
                      aria-label={fill(s.pages.pageOf, {
                        page: n.toLocaleString(locale),
                        count: pageCount.toLocaleString(locale),
                      })}
                      className={`${pageLink} ${n === state.page ? "border-emerald-600! bg-emerald-600! text-white!" : ""}`}
                    >
                      {n.toLocaleString(locale)}
                    </Link>
                  ),
                )}
                {state.page < pageCount ? (
                  <Link
                    href={listingHref({ ...state, page: state.page + 1 })}
                    rel="next"
                    className={pageLink}
                  >
                    {s.pages.next}
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </div>
        </div>
      </div>

      {drawer ? (
        <FilterDrawer onClose={() => setDrawer(false)} total={total}>
          {panel}
        </FilterDrawer>
      ) : null}
    </div>
  );
}

/** Search within the results, the offers switch and the category tree. Every control writes the URL. */
function FilterPanel({
  categories,
  trail,
  state,
}: {
  categories: NavCategory[];
  trail: NavCategory[];
  state: ListingState;
}) {
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const router = useRouter();
  const [text, setText] = React.useState(state.q);
  React.useEffect(() => setText(state.q), [state.q]);
  const inputId = React.useId();
  const open = new Set(trail.map((node) => node.id));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    router.push(
      listingHref({ ...state, q: text.trim().slice(0, 100), page: 1 }),
    );
  };

  const renderTree = (nodes: NavCategory[], depth: number) => (
    <ul
      className={
        depth > 0 ? "mt-0.5 ms-3 border-s border-slate-200 ps-2" : "space-y-0.5"
      }
    >
      {nodes.map((node) => {
        const active = node.slug === state.category;
        return (
          <li key={node.id}>
            <Link
              href={listingHref({
                ...state,
                category: node.slug,
                collection: "",
                page: 1,
              })}
              aria-current={active ? "true" : undefined}
              className={`flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-sm transition-colors ${
                active
                  ? "bg-emerald-50 font-bold text-emerald-800"
                  : open.has(node.id)
                    ? "font-semibold text-slate-900 hover:bg-slate-50"
                    : "text-slate-700 hover:bg-slate-50 hover:text-emerald-700"
              }`}
            >
              <span className="min-w-0 truncate">
                {localText(node.name, lang)}
              </span>
              <span className="shrink-0 text-xs font-medium text-slate-500">
                {node.productCount.toLocaleString(locale)}
              </span>
            </Link>
            {open.has(node.id) && node.children.length > 0
              ? renderTree(node.children, depth + 1)
              : null}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-6">
      <form role="search" onSubmit={submit}>
        <label
          htmlFor={inputId}
          className="mb-2 block text-sm font-bold text-slate-900"
        >
          {s.filters.searchWithin}
        </label>
        <div className="relative">
          <IconSearch
            className="pointer-events-none absolute inset-s-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="search"
            enterKeyHint="search"
            value={text}
            maxLength={100}
            onChange={(event) => setText(event.target.value)}
            placeholder={s.filters.searchPlaceholder}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pe-3 ps-9 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-600"
          />
        </div>
      </form>

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">
          {s.filters.offers}
        </h3>
        <button
          type="button"
          role="checkbox"
          aria-checked={state.deals}
          onClick={() =>
            router.push(listingHref({ ...state, deals: !state.deals, page: 1 }))
          }
          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-start text-sm font-semibold text-slate-800 hover:text-emerald-700"
        >
          <span
            className={`grid size-5 shrink-0 place-items-center rounded-md border ${state.deals ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white"}`}
          >
            {state.deals ? (
              <IconCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
          </span>
          <IconDiscount2
            className="h-4 w-4 text-amber-600"
            aria-hidden="true"
          />
          {s.shell.dealsOnly}
        </button>
      </div>

      <PriceRange state={state} />

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">
          {s.filters.availability}
        </h3>
        <button
          type="button"
          role="switch"
          aria-checked={state.inStock}
          onClick={() =>
            router.push(
              listingHref({ ...state, inStock: !state.inStock, page: 1 }),
            )
          }
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-1 text-start text-sm font-semibold text-slate-800 hover:text-emerald-700"
        >
          {s.filters.inStockOnly}
          <span
            className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${state.inStock ? "bg-emerald-600" : "bg-slate-300"}`}
          >
            <span
              className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${state.inStock ? "inset-s-4.5" : "inset-s-0.5"}`}
            />
          </span>
        </button>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">
          {s.filters.category}
        </h3>
        <Link
          href={listingHref({ ...state, category: "", page: 1 })}
          aria-current={state.category ? undefined : "true"}
          className={`mb-0.5 flex min-h-10 items-center rounded-lg px-2.5 text-sm ${state.category ? "text-slate-700 hover:bg-slate-50 hover:text-emerald-700" : "bg-emerald-50 font-bold text-emerald-800"}`}
        >
          {s.filters.allCategories}
        </Link>
        {renderTree(categories, 0)}
      </div>
    </div>
  );
}

/** Min and max price in taka. Shows Bangla digits in Bangla; accepts either kind. Applies on blur or Enter by writing the URL. */
function PriceRange({ state }: { state: ListingState }) {
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const router = useRouter();
  const show = (value: number | null) =>
    value === null ? "" : value.toLocaleString(locale, { useGrouping: false });
  const [min, setMin] = React.useState(show(state.priceMin));
  const [max, setMax] = React.useState(show(state.priceMax));
  React.useEffect(() => {
    setMin(show(state.priceMin));
    setMax(show(state.priceMax));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.priceMin, state.priceMax, locale]);

  const apply = () => {
    let priceMin = parsePrice(min);
    let priceMax = parsePrice(max);
    if (priceMin !== null && priceMax !== null && priceMin > priceMax)
      [priceMin, priceMax] = [priceMax, priceMin];
    setMin(show(priceMin));
    setMax(show(priceMax));
    if (priceMin === state.priceMin && priceMax === state.priceMax) return;
    router.push(listingHref({ ...state, priceMin, priceMax, page: 1 }));
  };
  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      apply();
    }
  };
  const field =
    "h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-600";
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-slate-900">
        {s.filters.price}
      </h3>
      <div className="flex items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={min}
          onChange={(e) => setMin(e.target.value)}
          onBlur={apply}
          onKeyDown={onKey}
          placeholder={s.filters.priceMin}
          aria-label={s.filters.priceMin}
          className={field}
        />
        <span aria-hidden="true" className="text-slate-500">
          -
        </span>
        <input
          type="text"
          inputMode="numeric"
          value={max}
          onChange={(e) => setMax(e.target.value)}
          onBlur={apply}
          onKeyDown={onKey}
          placeholder={s.filters.priceMax}
          aria-label={s.filters.priceMax}
          className={field}
        />
      </div>
    </div>
  );
}

/** Phone filter sheet: slides up, traps Escape, locks page scroll. The panel's links close it by changing the URL. */
function FilterDrawer({
  onClose,
  total,
  children,
}: {
  onClose: () => void;
  total: number;
  children: React.ReactNode;
}) {
  const { lang, s } = useStoreText();
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("button, a, input")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !ref.current) return;
      const items = Array.from(
        ref.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input",
        ),
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        className="absolute inset-0 bg-slate-900/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={s.filters.title}
        className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
          <h2 className="text-base font-bold text-slate-900">
            {s.filters.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={s.filters.close}
            className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-slate-100"
          >
            <IconX className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        <div className="border-t border-slate-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {fill(s.filters.showResults, {
              count: total.toLocaleString(lang === "bn" ? "bn-BD" : "en-US"),
            })}
          </button>
        </div>
      </div>
    </div>
  );
}
