"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCategory, IconHome, IconShoppingBag, IconTag, IconUser } from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { useNav } from "@/lib/nav-context";
import { bottomNavItem } from "@/lib/nav-nodes";
import { useNavUi } from "@/lib/nav-ui";
import { useStoreText } from "@/lib/text";

/** Phone-only quick navigation. The cart count lives in the cart bar above it, so the tab carries no badge of its own. */
export function BottomNav() {
  const { s } = useStoreText();
  const pathname = usePathname();
  const nav = useNav();
  const { openDrawer } = useNavUi();
  const { setCartOpen } = useCart();
  const offers = bottomNavItem(nav.main);
  const tab = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold";
  const idle = "text-slate-600";
  const on = "text-emerald-700";
  return (
    <nav
      aria-label={s.nav.bottom}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="flex">
        <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={`${tab} ${pathname === "/" ? on : idle}`}>
          <IconHome className="h-6 w-6" aria-hidden="true" />
          {s.nav.home}
        </Link>
        <button type="button" onClick={() => openDrawer("categories")} className={`${tab} ${idle}`}>
          <IconCategory className="h-6 w-6" aria-hidden="true" />
          {s.nav.categories}
        </button>
        {offers ? (
          <Link href={offers.href} className={`${tab} ${pathname === offers.href ? on : idle}`}>
            <IconTag className="h-6 w-6" aria-hidden="true" />
            {s.nav.offers}
          </Link>
        ) : null}
        <button type="button" onClick={() => setCartOpen(true)} className={`${tab} ${idle}`}>
          <IconShoppingBag className="h-6 w-6" aria-hidden="true" />
          {s.nav.cart}
        </button>
        <Link href="/account" aria-current={pathname.startsWith("/account") ? "page" : undefined} className={`${tab} ${pathname.startsWith("/account") ? on : idle}`}>
          <IconUser className="h-6 w-6" aria-hidden="true" />
          {s.nav.account}
        </Link>
      </div>
    </nav>
  );
}
