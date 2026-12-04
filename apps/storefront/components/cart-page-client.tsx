"use client";

import * as React from "react";
import Link from "next/link";
import { IconArrowRight, IconMinus, IconPackage, IconPlus, IconTrash } from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { cartEstimate } from "@/lib/cart-totals";
import { useDeliveryQuote } from "@/lib/delivery-zones";
import { takeReorderNotice } from "@/lib/reorder";
import { type DeliveryZone, formatBdt, resolveMediaUrl, variantTitleOf } from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";
import { CartSkeleton, DeliveryValue, EmptyCart, FreeDeliveryProgress } from "./cart-parts";

/** The full cart page: edit or remove lines, see totals, go on to checkout. Uses the same cart store as the drawer. */
export function CartPageClient({ deliveryZones }: { deliveryZones: DeliveryZone[] }) {
  const { hydrated, items, cartCount, cartSubtotal, updateQuantity, clearCart, cartNotice, dismissCartNotice } = useCart();
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const estimate = cartEstimate(cartSubtotal, useDeliveryQuote(deliveryZones));
  const { total, remainingForFree, progressPercent } = estimate;
  // Items "order again" could not add; read once, so a refresh does not show them again.
  const [reorderLeft, setReorderLeft] = React.useState<string[]>([]);
  React.useEffect(() => setReorderLeft(takeReorderNotice()), []);

  if (!hydrated) {
    return (
      <div className="page-container flex-1 py-6">
        <CartSkeleton label={s.account.loading} />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="page-container flex-1">
        <EmptyCart heading="h1" />
      </div>
    );
  }

  return (
    <div className="flex-1 pb-24 sm:pb-16">
      <div className="page-container pt-4 sm:pt-6">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-h1 font-bold text-slate-900">{s.cart.title}</h1>
            <p className="text-sm text-slate-600">{fill(s.cart.itemCount, { count: cartCount.toLocaleString(locale) })}</p>
          </div>
          <button
            type="button"
            onClick={clearCart}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <IconTrash className="h-4 w-4" aria-hidden="true" />
            {s.cart.clear}
          </button>
        </div>

        {cartNotice ? (
          <div role="status" className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{s.cart.updated}</span>
            <button type="button" onClick={dismissCartNotice} className="shrink-0 font-semibold underline">
              {s.cart.dismiss}
            </button>
          </div>
        ) : null}

        {reorderLeft.length > 0 ? (
          <div role="status" className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{fill(s.cart.reorderUnavailable, { names: reorderLeft.join(", ") })}</span>
            <button type="button" onClick={() => setReorderLeft([])} className="shrink-0 font-semibold underline">
              {s.cart.dismiss}
            </button>
          </div>
        ) : null}

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-4">
            {items.map(({ product, quantity }) => {
              const image = resolveMediaUrl(product.primaryImage);
              const variant = variantTitleOf(product, lang);
              return (
                <li key={product.variantId} className="flex flex-wrap items-center gap-3 py-4 sm:flex-nowrap">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                    {image ? <img src={image} alt={product.name} width={64} height={64} className="h-full w-full object-cover" /> : <IconPackage className="h-6 w-6" aria-hidden="true" />}
                  </div>
                  <div className="min-w-40 flex-1">
                    <Link href={`/product/${product.slug}`} className="text-sm font-bold text-slate-900 hover:text-emerald-700">
                      {product.name}
                    </Link>
                    {variant ? <p className="text-xs font-medium text-slate-700">{variant}</p> : null}
                    <p className="text-xs text-slate-500">
                      {product.approximateWeight ? `${s.variant.approximateBadge} ` : ""}
                      {pick(lang, product.unitLabelBn, product.unitLabelEn)} - {formatBdt(product.price, lang)}
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => updateQuantity(product.variantId, quantity - 1)}
                      aria-label={s.variant.decrease}
                      className="flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-white"
                    >
                      <IconMinus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span aria-live="polite" className="min-w-8 text-center text-sm font-bold text-slate-900">
                      {quantity.toLocaleString(locale)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(product.variantId, quantity + 1)}
                      aria-label={s.variant.increase}
                      className="flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-white"
                    >
                      <IconPlus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="ms-auto w-20 text-right text-sm font-bold text-slate-900" aria-label={s.cart.lineTotal}>
                    {formatBdt(product.price * quantity, lang)}
                  </p>
                  <button
                    type="button"
                    onClick={() => updateQuantity(product.variantId, 0)}
                    aria-label={s.shell.remove}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                  >
                    <IconTrash className="h-5 w-5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24">
            <h2 className="text-base font-bold text-slate-900">{s.cart.summary}</h2>
            <div className="mt-3">
              <FreeDeliveryProgress remaining={remainingForFree} percent={progressPercent} />
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>{s.shell.itemsPrice}</dt>
                <dd className="font-medium text-slate-900">{formatBdt(cartSubtotal, lang)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>{s.shell.estDelivery}</dt>
                <dd className="font-medium text-emerald-700">
                  <DeliveryValue estimate={estimate} />
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <dt>{s.shell.total}</dt>
                <dd>{estimate.exact || estimate.deliveryFee === null ? formatBdt(total, lang) : fill(s.cart.deliveryFrom, { amount: formatBdt(total, lang) })}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-slate-500">{s.cart.deliveryNote}</p>
            <Link href="/checkout" className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700">
              {s.shell.checkout}
              <IconArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
            <Link href="/products" className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50">
              {s.cart.continueShopping}
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
