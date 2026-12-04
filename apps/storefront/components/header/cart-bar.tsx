"use client";

import { usePathname } from "next/navigation";
import { IconShoppingBag } from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { formatBdt } from "@/lib/storefront-api";
import { fill, useStoreText } from "@/lib/text";

/**
 * Floating cart pill: bag icon, the word "Cart" with a count badge, and the running total. It appears while the cart has items
 * and opens the cart drawer. On phones it floats above the bottom navigation, on larger screens in the bottom corner.
 * Hidden on the cart and checkout pages, where the cart is already on screen.
 */
export function CartBar() {
  const { cartCount, cartSubtotal, setCartOpen, cartOpen } = useCart();
  const { lang, s } = useStoreText();
  const pathname = usePathname();
  if (
    cartCount === 0 ||
    cartOpen ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/cart")
  )
    return null;
  const count = cartCount.toLocaleString(lang === "bn" ? "bn-BD" : "en-US");
  const total = formatBdt(cartSubtotal, lang);
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-end px-4 lg:bottom-6 lg:px-6"
      style={{ bottom: "calc(4.5rem + env(safe-area-inset-bottom))" }}
    >
      <button
        type="button"
        onClick={() => setCartOpen(true)}
        aria-label={`${fill(s.nav.itemsInCart, { count })}, ${total}`}
        className="pointer-events-auto flex min-h-12 items-center gap-2.5 rounded-full bg-emerald-600 py-1.5 ps-4 pe-5 text-sm font-semibold text-white shadow-lg shadow-emerald-900/25 ring-1 ring-white/20 transition hover:bg-emerald-700 active:scale-[0.97]"
      >
        <span className="relative inline-flex">
          <IconShoppingBag className="h-6 w-6" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute -inset-e-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[11px] font-bold leading-none text-emerald-700 ring-2 ring-emerald-600"
          >
            {count}
          </span>
        </span>
        <span aria-hidden="true">{s.nav.cart}</span>
        <span aria-hidden="true" className="h-5 w-px bg-white/30" />
        <span aria-hidden="true" className="tabular-nums">
          {total}
        </span>
      </button>
    </div>
  );
}
