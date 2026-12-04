"use client";

import Link from "next/link";
import { IconMinus, IconPlus, IconShoppingBagPlus } from "@tabler/icons-react";
import {
  formatBdt,
  getDiscountPercent,
  resolveMediaUrl,
  type StorefrontProduct,
} from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";
import { SafeImage } from "./safe-image";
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

  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const action = "inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold";

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-3.5 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:shadow-md hover:shadow-slate-200/50">
      <div>
        {/* Clickable Image / Cover */}
        <Link
          href={`/product/${product.slug}`}
          className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl bg-slate-50"
        >
          <div className="absolute top-2.5 left-2.5 z-10 flex flex-col items-start gap-1">
            {discount ? (
              <span className="rounded-full bg-danger-600 px-2 py-0.5 text-[11px] font-bold leading-normal text-white shadow-xs">
                {fill(s.variant.off, { percent: discount.toLocaleString(locale) })}
              </span>
            ) : null}
            {product.isOrganic ? (
              <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold leading-normal text-white shadow-xs">
                {s.shell.organic}
              </span>
            ) : null}
          </div>

          <WishlistButton slug={product.slug} name={product.name} productId={product.productId} price={product.priceFrom} overlay />

          <SafeImage
            src={imageUrl}
            alt={product.name}
            iconClassName="size-12 transition duration-300 group-hover:scale-105 group-hover:text-emerald-500"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        </Link>

        {/* Details */}
        <div className="mt-3 space-y-1">
          <Link href={`/product/${product.slug}`} className="block">
            <h3 className="line-clamp-2 text-[15px] font-bold leading-[1.4] text-slate-900 transition group-hover:text-emerald-700">
              {product.name}
            </h3>
          </Link>
          <p className="line-clamp-1 text-xs leading-relaxed text-slate-600">
            {product.shortDescription ?? product.description}
          </p>
        </div>
      </div>

      {/* Price above, action below at full width: a 44px target that never wraps */}
      <div className="mt-3 flex flex-col gap-2.5 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-base font-bold leading-snug text-slate-900">
            {product.hasVariants ? fill(s.variant.from, { price }) : price}
          </span>
          {!product.hasVariants && product.compareAtPrice ? (
            <span className="text-xs text-slate-500 line-through">
              {formatBdt(product.compareAtPrice, lang)}
            </span>
          ) : null}
          {product.hasVariants ? null : <span className="text-xs text-slate-600">{unitLabel}</span>}
        </div>

        {outOfStock ? (
          <span className={`${action} bg-slate-100 text-slate-600`}>{s.variant.outOfStock}</span>
        ) : product.hasVariants ? (
          <Link
            href={`/product/${product.slug}`}
            className={`${action} whitespace-nowrap bg-emerald-50 text-emerald-700 transition hover:bg-emerald-600 hover:text-white active:scale-[0.98]`}
          >
            {s.variant.options}
          </Link>
        ) : quantity > 0 ? (
          <div className="flex h-11 w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50">
            <button
              type="button"
              onClick={() => onUpdateQty(product.defaultVariantId, quantity - 1)}
              aria-label={s.variant.decrease}
              className="flex size-11 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
            >
              <IconMinus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-7 text-center text-sm font-bold text-emerald-900">
              {quantity.toLocaleString(locale)}
            </span>
            <button
              type="button"
              onClick={() => onUpdateQty(product.defaultVariantId, quantity + 1)}
              aria-label={s.variant.increase}
              className="flex size-11 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
            >
              <IconPlus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className={`${action} whitespace-nowrap bg-emerald-50 text-emerald-700 transition hover:bg-emerald-600 hover:text-white active:scale-[0.98]`}
          >
            <IconShoppingBagPlus className="h-4 w-4" aria-hidden="true" />
            <span>{s.variant.add}</span>
          </button>
        )}
      </div>
    </article>
  );
}
