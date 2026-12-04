"use client";

import Link from "next/link";
import {
  IconArrowRight,
  IconMinus,
  IconPackage,
  IconPlus,
  IconShoppingBag,
  IconTrash,
  IconTruckDelivery,
  IconX,
} from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { cartEstimate } from "@/lib/cart-totals";
import { formatBdt, resolveMediaUrl, variantTitleOf } from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";


export function CartDrawer() {
  const { items, cartSubtotal, cartOpen, setCartOpen, updateQuantity, cartNotice, dismissCartNotice } =
    useCart();
  const { lang, s } = useStoreText();

  if (!cartOpen) return null;

  const { deliveryFee, total, remainingForFree, progressPercent } = cartEstimate(cartSubtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label={s.shell.close}
        onClick={() => setCartOpen(false)}
        className="fixed inset-0 cursor-default bg-slate-900/45 backdrop-blur-[2px] transition-opacity"
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <IconShoppingBag className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">
              {s.shell.cartTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label={s.shell.close}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <IconX className="h-5 w-5" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <IconShoppingBag className="h-7 w-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {s.shell.cartEmpty}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {s.shell.cartEmptyHint}
            </p>
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="mt-5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              {s.shell.cartBrowse}
            </button>
          </div>
        ) : (
          <>
            {cartNotice ? (
              <div role="status" className="flex items-start justify-between gap-3 border-b border-amber-100 bg-amber-50 px-5 py-3 text-xs text-amber-900">
                <span>{s.cart.updated}</span>
                <button type="button" onClick={dismissCartNotice} className="shrink-0 font-semibold underline">
                  {s.cart.dismiss}
                </button>
              </div>
            ) : null}

            {/* Free delivery progress */}
            <div className="border-b border-slate-100 bg-emerald-50/60 px-5 py-3">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-900">
                <IconTruckDelivery className="h-4 w-4 text-emerald-600" />
                {remainingForFree > 0 ? (
                  <span>
                    {fill(s.shell.freeMore, { amount: formatBdt(remainingForFree, lang) })}
                  </span>
                ) : (
                  <span className="font-semibold text-emerald-700">
                    {s.shell.freeReached}
                  </span>
                )}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/70">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Cart items */}
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5 py-2">
              {items.map(({ product, quantity }) => {
                const imgUrl = resolveMediaUrl(product.primaryImage);
                return (
                  <div
                    key={product.variantId}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <IconPackage className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <Link
                          href={`/product/${product.slug}`}
                          onClick={() => setCartOpen(false)}
                          className="text-sm font-bold text-slate-900 hover:text-emerald-700"
                        >
                          {product.name}
                        </Link>
                        {variantTitleOf(product, lang) ? (
                          <p className="text-xs font-medium text-slate-700">{variantTitleOf(product, lang)}</p>
                        ) : null}
                        <p className="text-xs text-slate-500">
                          {product.approximateWeight ? `${s.variant.approximateBadge} ` : ""}
                          {pick(lang, product.unitLabelBn, product.unitLabelEn)} •{" "}
                          {formatBdt(product.price, lang)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(product.variantId, quantity - 1)
                          }
                          aria-label={s.variant.decrease}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-slate-900"
                        >
                          <IconMinus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-6 text-center text-xs font-bold text-slate-900">
                          {quantity.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(product.variantId, quantity + 1)
                          }
                          aria-label={s.variant.increase}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-slate-900"
                        >
                          <IconPlus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => updateQuantity(product.variantId, 0)}
                        aria-label={s.shell.remove}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                      >
                        <IconTrash className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer -> Navigate to dedicated /checkout page */}
            <div className="border-t border-slate-200 bg-slate-50/80 px-5 py-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>{s.shell.itemsPrice}</span>
                  <span className="font-medium text-slate-900">
                    {formatBdt(cartSubtotal, lang)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{s.shell.estDelivery}</span>
                  <span className="font-medium text-emerald-700">
                    {deliveryFee === 0 ? s.shell.free : formatBdt(deliveryFee, lang)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>{s.shell.total}</span>
                  <span>{formatBdt(total, lang)}</span>
                </div>
              </div>

              <Link
                href="/cart"
                onClick={() => setCartOpen(false)}
                className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                {s.cart.viewCart}
              </Link>
              <Link
                href="/checkout"
                onClick={() => setCartOpen(false)}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <span>{s.shell.checkout}</span>
                <IconArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
