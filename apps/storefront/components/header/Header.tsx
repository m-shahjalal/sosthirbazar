"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconMenu2, IconPackage, IconSearch, IconShoppingBag, IconUser, IconX } from "@tabler/icons-react";
import { useAccount } from "@/lib/account-context";
import { useCart } from "@/lib/cart-context";
import { useNavUi } from "@/lib/nav-ui";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { LanguageSwitch } from "./LanguageSwitch";
import { PrimaryNav } from "./PrimaryNav";

const DISMISS_KEY = "bagdad-announcement-dismissed";
const HIDE_AFTER_PX = 56;

/** Clicks on the logo, search, language, account and cart; the category navigation sits in the row below on desktop. */
export function Header() {
  const settings = useStoreSettings();
  const { customer } = useAccount();
  const { cartCount, setCartOpen } = useCart();
  const { openDrawer } = useNavUi();
  const { lang, s } = useStoreText();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const [query, setQuery] = React.useState(params.get("q") ?? "");
  const [dismissed, setDismissed] = React.useState(true);
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, []);
  React.useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);

  // On a phone the header leaves the screen while scrolling down and returns on the first scroll up.
  React.useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      if (window.matchMedia("(min-width: 1024px)").matches) return setHidden(false);
      if (now > last && now > HIDE_AFTER_PX) setHidden(true);
      else if (now < last) setHidden(false);
      last = now;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const announcement = settings.home.hero.announcementEnabled ? settings.announcementText || s.shell.banner : "";
  const announcementHref = settings.home.hero.announcementHref;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
  };
  const showTrack = pathname !== "/track";

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-emerald-700 focus:shadow-lg"
      >
        {s.nav.skipToContent}
      </a>
      {!dismissed && announcement ? (
        <div className="bg-emerald-700 text-white">
          <div className="page-container relative flex min-h-9 items-center justify-center py-1.5 pe-11 ps-11 text-center text-xs font-medium sm:text-[0.8125rem]">
            {announcementHref ? (
              <Link href={announcementHref} className="underline-offset-2 hover:underline">
                {announcement}
              </Link>
            ) : (
              <span>{announcement}</span>
            )}
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem(DISMISS_KEY, "1");
                setDismissed(true);
              }}
              aria-label={s.nav.dismiss}
              className="absolute end-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg hover:bg-white/10 sm:end-3"
            >
              <IconX className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <header
        className={`sticky top-0 z-40 border-b border-slate-200 bg-white transition-transform duration-200 ${hidden ? "-translate-y-full" : ""}`}
      >
        <div className="page-container flex flex-wrap items-center gap-x-2 gap-y-2 py-2 lg:flex-nowrap lg:gap-x-4 lg:py-3">
          <button
            type="button"
            onClick={() => openDrawer("root")}
            aria-label={s.nav.openMenu}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-800 hover:bg-slate-100 lg:hidden"
          >
            <IconMenu2 className="h-6 w-6" aria-hidden="true" />
          </button>

          <Link href="/" className="me-auto flex shrink-0 items-center rounded-lg lg:me-0" aria-label={settings.storeName}>
            <img src="/logo.png" alt="" width={92} height={40} className="h-10 w-auto object-contain" />
          </Link>

          <form
            role="search"
            onSubmit={submit}
            className="order-last w-full lg:order-none lg:max-w-xl lg:flex-1"
          >
            <label htmlFor="site-search" className="sr-only">
              {s.nav.searchLabel}
            </label>
            <div className="relative flex items-center">
              <IconSearch className="pointer-events-none absolute start-3.5 h-5 w-5 text-slate-500" aria-hidden="true" />
              <input
                id="site-search"
                type="search"
                value={query}
                maxLength={100}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={s.shell.searchPlaceholder}
                className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pe-24 ps-11 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-600 focus:bg-white"
              />
              <button
                type="submit"
                className="absolute end-1 top-1 inline-flex h-9 items-center rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {s.nav.search}
              </button>
            </div>
          </form>

          <div className="flex items-center gap-1">
            {showTrack ? (
              <Link
                href="/track"
                className="hidden min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 lg:inline-flex"
              >
                <IconPackage className="h-5 w-5" aria-hidden="true" />
                {s.nav.trackOrder}
              </Link>
            ) : null}
            <LanguageSwitch />
            {settings.customerLogin && customer !== undefined ? (
              <Link
                href={customer ? "/account" : "/login"}
                className="hidden min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:inline-flex"
              >
                <IconUser className="h-5 w-5" aria-hidden="true" />
                {customer ? s.nav.myOrders : s.nav.signIn}
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={cartCount > 0 ? fill(s.nav.itemsInCart, { count: cartCount.toLocaleString(locale) }) : s.nav.viewCart}
              className="relative inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <IconShoppingBag className="h-5 w-5" aria-hidden="true" />
              <span className="hidden sm:inline">{s.nav.cart}</span>
              {cartCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute -end-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-950 px-1.5 text-xs font-bold text-white ring-2 ring-white"
                >
                  {cartCount.toLocaleString(locale)}
                </span>
              ) : null}
            </button>
          </div>
        </div>
        <PrimaryNav />
      </header>
    </>
  );
}
