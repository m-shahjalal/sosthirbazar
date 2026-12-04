"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconArrowLeft,
  IconCheck,
  IconMinus,
  IconPackage,
  IconPlus,
  IconShieldCheck,
  IconShoppingBagPlus,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { track } from "@/lib/tracking";
import {
  type CartLine,
  formatBdt,
  getDiscountPercent,
  resolveMediaUrl,
  type StorefrontProduct,
  type StorefrontProductDetail,
  type StorefrontVariant,
} from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";
import { ProductCard } from "./product-card";
import { ProductTabs, ShareButtons } from "./product-extras";
import { RecentlyViewed } from "./saved-products";
import { WishlistButton } from "./wishlist-button";
import { recordViewed } from "@/lib/saved-store";
import { lineFromCard } from "@/lib/cart-context";

interface ProductDetailClientProps {
  product: StorefrontProductDetail;
  relatedProducts: StorefrontProduct[];
}

/** The variant whose option values are all the selected ones. */
function findVariant(variants: StorefrontVariant[], selected: Record<string, string>) {
  return variants.find((variant) => variant.optionValues.every((value) => selected[value.optionId] === value.valueId));
}

/** Per option: a value is offered when some variant with it, and the other selected values, can be ordered. */
function availableValues(variants: StorefrontVariant[], selected: Record<string, string>, optionId: string, valueId: string) {
  return variants.some(
    (variant) =>
      variant.inStock &&
      variant.optionValues.every((value) => (value.optionId === optionId ? value.valueId === valueId : selected[value.optionId] === undefined || selected[value.optionId] === value.valueId)),
  );
}

export function ProductDetailClient({
  product,
  relatedProducts,
}: ProductDetailClientProps) {
  const { addItem, updateQuantity, getQuantity, setCartOpen } = useCart();
  const router = useRouter();
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const first = product.variants.find((variant) => variant.inStock) ?? product.variants[0];
  const [selected, setSelected] = React.useState<Record<string, string>>(
    Object.fromEntries((first?.optionValues ?? []).map((value) => [value.optionId, value.valueId]))
  );
  const variant = findVariant(product.variants, selected) ?? first;
  const [selectedQty, setSelectedQty] = React.useState(1);
  const primaryImage = product.primaryImage ?? product.images[0]?.url ?? null;
  const [manualImage, setManualImage] = React.useState<{ variantId: string; url: string } | null>(null);
  // The gallery shows the variant's own image when it has one; a thumbnail the shopper picks wins until the variant changes.
  const activeImage = manualImage && manualImage.variantId === variant?.id ? manualImage.url : (variant?.imageUrl ?? primaryImage);

  const viewedProduct = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (viewedProduct.current === product.productId) return;
    viewedProduct.current = product.productId;
    track("ViewContent", { items: [{ id: product.productId, name: product.name, price: product.priceFrom, quantity: 1 }] });
  }, [product.productId, product.priceFrom]);
  React.useEffect(() => recordViewed(product.slug), [product.slug]);
  const price = variant?.price ?? product.priceFrom;
  const compareAt = variant?.compareAtPrice ?? null;
  const inCartQty = variant ? getQuantity(variant.id) : 0;
  const discount = getDiscountPercent(price, compareAt);
  const unitLabel = variant ? pick(lang, variant.unitLabelBn, variant.unitLabelEn) : "";
  const resolvedActiveImage = resolveMediaUrl(activeImage);
  const outOfStock = !variant?.inStock;
  const maxQty = variant && !variant.continueSelling ? Math.max(1, variant.stockQuantity) : 99;
  const lowStock = variant && !variant.continueSelling && variant.stockQuantity > 0 && variant.stockQuantity <= 5;
  const backorder = variant?.continueSelling && variant.stockQuantity <= 0;

  function choose(optionId: string, valueId: string) {
    const next = { ...selected, [optionId]: valueId };
    // Keep the shopper's other choices when that combination exists and can be ordered; otherwise move to the nearest one that can.
    const exact = findVariant(product.variants, next);
    if (exact?.inStock) {
      setSelected(next);
    } else {
      const near =
        product.variants.find((candidate) => candidate.inStock && candidate.optionValues.some((value) => value.optionId === optionId && value.valueId === valueId)) ??
        exact;
      setSelected(near ? Object.fromEntries(near.optionValues.map((value) => [value.optionId, value.valueId])) : next);
    }
    setSelectedQty(1);
  }

  function currentLine(): CartLine | null {
    if (!variant) return null;
    return {
      variantId: variant.id,
      productId: product.productId,
      slug: product.slug,
      name: product.name,
      variantTitleBn: variant.titleBn,
      variantTitleEn: variant.titleEn,
      unitLabelBn: variant.unitLabelBn,
      unitLabelEn: variant.unitLabelEn,
      price: variant.price,
      primaryImage: variant.imageUrl ?? primaryImage,
      approximateWeight: variant.approximateWeight,
      maxQuantity: variant.continueSelling ? null : variant.stockQuantity,
    };
  }

  function addToCart() {
    const line = currentLine();
    if (!line) return;
    addItem(line, selectedQty);
    setCartOpen(true);
  }

  /** Adds the chosen quantity and goes straight to checkout, without opening the drawer. */
  function buyNow() {
    const line = currentLine();
    if (!line) return;
    addItem(line, selectedQty);
    router.push("/checkout");
  }

  return (
    <div className="min-h-screen bg-[#f8faf9]">

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Breadcrumb */}
        <nav className="mb-6 flex items-center gap-2 text-xs text-slate-500">
          <Link
            href="/"
            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-emerald-700"
          >
            <IconArrowLeft className="h-3.5 w-3.5" />
            <span>{s.pages.home}</span>
          </Link>
          <span>/</span>
          <span>{product.categoryName}</span>
          <span>/</span>
          <span className="font-semibold text-slate-800">{product.name}</span>
        </nav>

        <div className="grid gap-8 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-8 lg:grid-cols-12">
          {/* Gallery */}
          <div className="space-y-3 lg:col-span-6">
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-slate-50">
              {discount ? (
                <span className="absolute top-3 left-3 z-10 rounded-full bg-danger-600 px-3 py-1 text-xs font-bold text-white">
                  {fill(s.variant.off, { percent: discount.toLocaleString(locale) })}
                </span>
              ) : null}

              {resolvedActiveImage ? (
                <img
                  src={resolvedActiveImage}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-300">
                  <IconPackage className="h-20 w-20 stroke-[1.3]" />
                  <span className="text-xs font-medium text-slate-400">
                    {product.categoryName}
                  </span>
                </div>
              )}
            </div>

            {product.images.length > 1 ? (
              <div className="flex gap-2 overflow-x-auto">
                {product.images.map((img) => {
                  const thumb = resolveMediaUrl(img.url);
                  if (!thumb) return null;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setManualImage({ variantId: variant?.id ?? "", url: img.url })}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${
                        activeImage === img.url
                          ? "border-emerald-600"
                          : "border-transparent"
                      }`}
                    >
                      <img
                        src={thumb}
                        alt={img.altText ?? product.name}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Info */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  {product.categoryName}
                </span>
                {product.isOrganic ? (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                    {s.shell.organic}
                  </span>
                ) : null}
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    outOfStock
                      ? "bg-danger-50 text-danger-700"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {outOfStock ? s.variant.outOfStock : backorder ? s.variant.backorder : s.variant.inStock}
                </span>
              </div>

              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
                {product.name}
              </h1>

              {product.options.map((option) => (
                <fieldset key={option.id} className="space-y-2">
                  <legend className="text-sm font-semibold text-slate-800">
                    {pick(lang, option.nameBn, option.nameEn)}
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {option.values.map((value) => {
                      const active = selected[option.id] === value.id;
                      const available = availableValues(product.variants, selected, option.id, value.id);
                      const label = pick(lang, value.labelBn, value.labelEn);
                      return (
                        <button
                          key={value.id}
                          type="button"
                          aria-pressed={active}
                          aria-label={available ? label : fill(s.variant.unavailableOption, { value: label })}
                          onClick={() => choose(option.id, value.id)}
                          className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                            active
                              ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                          } ${available ? "" : "text-slate-400 line-through decoration-slate-300"}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}

              <p className="text-sm text-slate-500">
                {fill(s.variant.packSize, { unit: unitLabel })}
              </p>

              <div className="flex items-baseline gap-3 pt-1">
                <span className="text-3xl font-bold text-slate-900">
                  {formatBdt(price, lang)}
                </span>
                {compareAt ? (
                  <span className="text-lg text-slate-400 line-through">
                    {formatBdt(compareAt, lang)}
                  </span>
                ) : null}
              </div>
              {variant?.approximateWeight ? (
                <p className="text-xs font-medium text-amber-700">{s.variant.approximateWeight}</p>
              ) : null}
              {lowStock ? (
                <p className="text-xs font-semibold text-amber-700">{fill(s.variant.lowStock, { count: variant.stockQuantity.toLocaleString(locale) })}</p>
              ) : null}

              <p className="text-sm leading-relaxed text-slate-600">
                {product.description ?? product.shortDescription}
              </p>

              <div className="grid gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-xs text-slate-600 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <IconTruckDelivery className="h-4 w-4 text-emerald-600" />
                  <span>{s.shell.homeDelivery}</span>
                </div>
                <div className="flex items-center gap-2">
                  <IconShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>{s.shell.easyReturn}</span>
                </div>
              </div>
            </div>

            {/* Add to cart controls */}
            <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
              {outOfStock ? (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-xl bg-slate-200 py-3.5 text-sm font-semibold text-slate-500"
                >
                  {s.variant.soldOutButton}
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                      aria-label={s.variant.decrease}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                    >
                      <IconMinus className="h-4 w-4" />
                    </button>
                    <span className="min-w-10 text-center text-sm font-bold text-slate-900">
                      {selectedQty.toLocaleString(locale)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedQty((q) =>
                          Math.min(maxQty, q + 1)
                        )
                      }
                      aria-label={s.variant.increase}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                    >
                      <IconPlus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={addToCart}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <IconShoppingBagPlus className="h-5 w-5" />
                    <span>
                      {fill(s.variant.addToCart, { price: formatBdt(price * selectedQty, lang) })}
                    </span>
                  </button>
                  <WishlistButton slug={product.slug} name={product.name} />
                </div>
              )}
              {outOfStock ? null : (
                <button
                  type="button"
                  onClick={buyNow}
                  className="flex min-h-12 w-full items-center justify-center rounded-xl border border-emerald-600 bg-white px-6 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  {s.product.buyNow}
                </button>
              )}

              {inCartQty > 0 ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <IconCheck className="h-4 w-4" />
                  <span>
                    {fill(s.variant.inCart, { count: inCartQty.toLocaleString(locale) })}
                  </span>
                </p>
              ) : null}

              <ShareButtons name={product.name} />
            </div>
          </div>
        </div>

        <ProductTabs product={product} />

        {/* Related products */}
        {relatedProducts.length > 0 ? (
          <section className="mt-12">
            <h2 className="mb-5 text-xl font-bold text-slate-900">
              {s.shell.moreInCategory}
            </h2>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {relatedProducts.map((rel) => (
                <ProductCard
                  key={rel.id}
                  product={rel}
                  quantity={getQuantity(rel.defaultVariantId)}
                  onAdd={(p) => addItem(lineFromCard(p), 1)}
                  onUpdateQty={updateQuantity}
                />
              ))}
            </div>
          </section>
        ) : null}

        <RecentlyViewed exclude={product.slug} className="mt-12" />
      </main>
    </div>
  );
}
