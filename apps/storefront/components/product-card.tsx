"use client";

import Link from "next/link";
import { IconMinus, IconPackage, IconPlus, IconShoppingBagPlus } from "@tabler/icons-react";
import {
  formatBdt,
  getDiscountPercent,
  resolveMediaUrl,
  type StorefrontProduct,
} from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";
import { WishlistButton } from "./wishlist-button";

interface ProductCardProps {
  product: StorefrontProduct;
  /** Quantity of the default variant in the cart (cards with choices send people to the product page). */
  quantity: number;
  onAdd: (product: StorefrontProduct) => void;
  onUpdateQty: (variantId: string, qty: number) => void;
}

export function ProductCard({
  product,
  quantity,
  onAdd,
  onUpdateQty,
}: ProductCardProps) {
  const { lang, s } = useStoreText();
  const discount = getDiscountPercent(product.priceFrom, product.compareAtPrice);
  const imageUrl = resolveMediaUrl(product.primaryImage);
  const unitLabel = pick(lang, product.defaultUnitLabelBn, product.defaultUnitLabelEn);
  const outOfStock = !product.inStock;
  const price = formatBdt(product.priceFrom, lang);

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-3.5 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:shadow-md hover:shadow-slate-200/50">
      <div>
        {/* Clickable Image / Cover */}
        <Link
          href={`/product/${product.slug}`}
          className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl bg-slate-50"
        >
          <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5">
            {discount ? (
              <span className="rounded-full bg-danger-600 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs">
                {fill(s.variant.off, { percent: discount.toLocaleString(lang === "bn" ? "bn-BD" : "en-US") })}
              </span>
            ) : null}
            {product.isOrganic ? (
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                {s.shell.organic}
              </span>
            ) : null}
          </div>

          <WishlistButton slug={product.slug} name={product.name} overlay />

          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-slate-300 transition duration-300 group-hover:scale-105 group-hover:text-emerald-500">
              <IconPackage className="h-12 w-12 stroke-[1.5]" />
              <span className="text-[11px] font-medium text-slate-400">
                {product.categoryName}
              </span>
            </div>
          )}

          {product.hasVariants ? null : (
            <span className="absolute right-2.5 bottom-2.5 rounded-lg bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-xs">
              {unitLabel}
            </span>
          )}
        </Link>

        {/* Details */}
        <div className="mt-3 space-y-1">
          <Link href={`/product/${product.slug}`} className="block">
            <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-slate-900 transition group-hover:text-emerald-700">
              {product.name}
            </h3>
          </Link>
          <p className="line-clamp-1 text-xs text-slate-500">
            {product.shortDescription ?? product.description}
          </p>
        </div>
      </div>

      {/* Price & Action */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-slate-900">
              {product.hasVariants ? fill(s.variant.from, { price }) : price}
            </span>
            {!product.hasVariants && product.compareAtPrice ? (
              <span className="text-xs text-slate-400 line-through">
                {formatBdt(product.compareAtPrice, lang)}
              </span>
            ) : null}
          </div>
          {product.hasVariants ? null : <span className="text-[11px] text-slate-500">{unitLabel}</span>}
        </div>

        {outOfStock ? (
          <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
            {s.variant.outOfStock}
          </span>
        ) : product.hasVariants ? (
          <Link
            href={`/product/${product.slug}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white active:scale-[0.97]"
          >
            <span>{s.variant.chooseOptions}</span>
          </Link>
        ) : quantity > 0 ? (
          <div className="inline-flex items-center rounded-xl border border-emerald-200 bg-emerald-50 p-0.5">
            <button
              type="button"
              onClick={() => onUpdateQty(product.defaultVariantId, quantity - 1)}
              aria-label={s.variant.decrease}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
            >
              <IconMinus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-7 text-center text-sm font-bold text-emerald-900">
              {quantity.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
            </span>
            <button
              type="button"
              onClick={() => onUpdateQty(product.defaultVariantId, quantity + 1)}
              aria-label={s.variant.increase}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
            >
              <IconPlus className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white active:scale-[0.97]"
          >
            <IconShoppingBagPlus className="h-4 w-4" />
            <span>{s.variant.add}</span>
          </button>
        )}
      </div>
    </article>
  );
}
