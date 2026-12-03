"use client";

import Link from "next/link";
import {
  IconMapPin,
  IconSearch,
  IconShoppingBag,
  IconSparkles,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { useAccount } from "@/lib/account-context";
import { useStoreText } from "@/lib/text";
import { useCart } from "@/lib/cart-context";
import { formatBdt } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
interface HeaderProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  showSearch?: boolean;
}

export function Header({
  searchQuery = "",
  onSearchChange,
  showSearch = true,
}: HeaderProps) {
  const { cartCount, cartSubtotal, setCartOpen } = useCart();
  const settings = useStoreSettings();
  const { customer } = useAccount();
  const { lang, s } = useStoreText();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="bg-emerald-700 px-4 py-1.5 text-center text-xs font-medium text-white sm:text-[13px]">
        <span className="inline-flex items-center gap-1.5">
          <IconSparkles className="h-3.5 w-3.5 text-amber-300" />
          {settings.announcementText || s.shell.banner}
        </span>
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center focus:outline-none">
          <img
            src="/logo.png"
            alt={settings.storeName}
            className="h-12 w-auto object-contain sm:h-14"
          />
        </Link>

        <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 lg:flex">
          <IconMapPin className="h-4 w-4 text-emerald-600" />
          <span>{s.shell.zone}</span>
        </div>

        {showSearch && onSearchChange ? (
          <div className="order-3 w-full md:order-2 md:max-w-md md:flex-1">
            <div className="relative flex items-center">
              <IconSearch className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={s.shell.searchPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label={s.shell.clearSearch}
                  className="absolute right-2.5 rounded-full p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
                >
                  <IconX className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div></div>
        )}

        <div className="order-2 flex items-center gap-2 md:order-3">
          {settings.customerLogin && customer !== undefined ? (
            <Link
              href={customer ? "/account" : "/login"}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700"
            >
              <IconUser className="h-4 w-4" />
              <span className="hidden sm:inline">
                {customer ? s.account.myOrders : s.account.signIn}
              </span>
              <span className="sr-only sm:hidden">
                {customer ? s.account.myOrders : s.account.signIn}
              </span>
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="group relative inline-flex items-center gap-2.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
          >
            <IconShoppingBag className="h-4 w-4 text-emerald-300 transition group-hover:text-white" />
            <span>{s.shell.cart}</span>
            {cartCount > 0 ? (
              <>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-xs font-bold text-white">
                  {cartCount.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
                </span>
                <span className="hidden border-l border-white/20 pl-2.5 text-xs font-medium text-slate-200 sm:inline">
                  {formatBdt(cartSubtotal)}
                </span>
              </>
            ) : (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium text-slate-200">
                {(0).toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
