"use client";

import Link from "next/link";
import { IconArrowRight, IconMinus, IconPackage, IconPlus, IconShoppingBag, IconTrash, IconTruckDelivery } from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { cartEstimate } from "@/lib/cart-totals";
import { formatBdt, resolveMediaUrl, variantTitleOf } from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";

/** The full cart page: edit or remove lines, see totals, go on to checkout. Uses the same cart store as the drawer. */
export function CartPageClient() {
  const { items, cartCount, cartSubtotal, updateQuantity, clearCart, cartNotice, dismissCartNotice } = useCart();
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const { deliveryFee, total, remainingForFree, progressPercent } = cartEstimate(cartSubtotal);

  if (items.length === 0) {
    return (
      <main id="main" className="page-container flex-1 py-16 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <IconShoppingBag className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-h1 font-bold text-slate-900">{s.shell.cartEmpty}</h1>
        <p className="mt-1 text-sm text-slate-600">{s.shell.cartEmptyHint}</p>
        <Link href="/products" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700">
          {s.shell.cartBrowse}
        </Link>
      </main>
    );
  }

  return (
    <main id="main" className="flex-1 pb-24 sm:pb-16">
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
                  <div className="min-w-0 flex-1">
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
                  <p className="w-20 text-right text-sm font-bold text-slate-900" aria-label={s.cart.lineTotal}>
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
            <div className="mt-3 rounded-xl bg-emerald-50/60 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-900">
                <IconTruckDelivery className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                {remainingForFree > 0 ? <span>{fill(s.shell.freeMore, { amount: formatBdt(remainingForFree, lang) })}</span> : <span className="font-semibold text-emerald-700">{s.shell.freeReached}</span>}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-emerald-200/70">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>{s.shell.itemsPrice}</dt>
                <dd className="font-medium text-slate-900">{formatBdt(cartSubtotal, lang)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>{s.shell.estDelivery}</dt>
                <dd className="font-medium text-emerald-700">{deliveryFee === 0 ? s.shell.free : formatBdt(deliveryFee, lang)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <dt>{s.shell.total}</dt>
                <dd>{formatBdt(total, lang)}</dd>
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
    </main>
  );
}
