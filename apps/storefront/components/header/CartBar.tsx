"use client";

import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart-context";
import { formatBdt } from "@/lib/storefront-api";
import { fill, useStoreText } from "@/lib/text";

/** A phone-only bar above the bottom navigation while the cart has items. Hidden on pages that are the checkout. */
export function CartBar() {
  const { cartCount, cartSubtotal, setCartOpen } = useCart();
  const { lang, s } = useStoreText();
  const pathname = usePathname();
  if (cartCount === 0 || pathname.startsWith("/checkout")) return null;
  return (
    <div className="fixed inset-x-0 bottom-14 z-30 px-3 pb-2 lg:hidden" style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}>
      <button
        type="button"
        onClick={() => setCartOpen(true)}
        className="flex min-h-12 w-full items-center justify-between rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-lg"
      >
        <span>{fill(s.nav.cartTotal, { count: cartCount.toLocaleString(lang === "bn" ? "bn-BD" : "en-US"), total: formatBdt(cartSubtotal, lang) })}</span>
        <span>{s.nav.viewCart}</span>
      </button>
    </div>
  );
}
