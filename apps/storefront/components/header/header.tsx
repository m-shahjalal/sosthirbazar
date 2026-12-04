"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  IconMenu2,
  IconPhone,
  IconSearch,
  IconHeart,
  IconShoppingBag,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { useAccount } from "@/lib/account-context";
import { useWishlist } from "@/lib/saved-store";
import { useCart } from "@/lib/cart-context";
import { useNavUi } from "@/lib/nav-ui";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { localDigits, telHref } from "@/lib/text-utils";
import { LanguageSwitch } from "./language-switch";
import { CategoryNav } from "./category-nav";

/** One size and stroke for every icon in the bar, so they read as a set. */
const ICON = { size: 20, stroke: 1.75 } as const;

const DISMISS_KEY = "bagdad-announcement-dismissed";

/**
 * Same structure as the Belmonte shop: a thin utility strip, then one brand bar with the logo, the centered category
 * navigation and the icon controls (search, wishlist, account, bag, and the menu button on small screens). The whole header
 * is sticky so the categories stay reachable down a long page.
 */
export function Header() {
  const settings = useStoreSettings();
  const { customer } = useAccount();
  const { cartCount, setCartOpen } = useCart();
  const wishCount = useWishlist().slugs.length;
  const { openDrawer } = useNavUi();
  const { lang, s } = useStoreText();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const hotline = settings.home.info.hotline || settings.hotline;
  const [query, setQuery] = React.useState(params.get("q") ?? "");
  const [dismissed, setDismissed] = React.useState(true);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchInput = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);

  React.useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, []);
  React.useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);

  const announcement = settings.home.hero.announcementEnabled
    ? settings.announcementText || s.shell.banner
    : "";
  const announcementHref = settings.home.hero.announcementHref;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    setSearchOpen(false);
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  };

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:inset-s-3 focus:top-3 focus:z-60 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-emerald-700 focus:shadow-lg"
      >
        {s.nav.skipToContent}
      </a>
      {!dismissed && announcement ? (
        <div className="bg-emerald-700 text-white">
          <div className="page-container relative flex min-h-9 items-center justify-center py-1.5 pe-11 ps-11 text-center text-xs font-medium sm:text-[0.8125rem]">
            {announcementHref ? (
              <Link
                href={announcementHref}
                className="underline-offset-2 hover:underline"
              >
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
              className="absolute inset-e-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg hover:bg-white/10 sm:inset-e-3"
            >
              <IconX className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-40">
        <div className="hidden border-b border-slate-100 bg-slate-50 md:block">
          <nav
            aria-label={s.pages.utilityLabel}
            className="page-container flex h-8 items-center justify-end gap-1"
          >
            {[
              { href: "/about", label: s.pages.aboutUs },
              { href: "/track", label: s.nav.trackOrder },
              { href: "/contact", label: s.pages.contact },
            ].map((link, index) => (
              <React.Fragment key={link.href}>
                {index > 0 ? (
                  <span
                    aria-hidden="true"
                    className="select-none text-xs text-slate-300"
                  >
                    |
                  </span>
                ) : null}
                <Link
                  href={link.href}
                  aria-current={pathname === link.href ? "page" : undefined}
                  className="inline-flex min-h-8 items-center px-2 text-xs font-medium text-slate-600 hover:text-emerald-700 aria-[current=page]:text-emerald-700"
                >
                  {link.label}
                </Link>
              </React.Fragment>
            ))}
          </nav>
        </div>

        <div className="border-b border-slate-200/70 bg-white supports-backdrop-filter:bg-white/80 supports-backdrop-filter:backdrop-blur-md">
          <div className="page-container relative grid h-14 grid-cols-[auto_1fr_auto] items-center gap-3 lg:h-16">
            <Link
              href="/"
              className="flex h-11 shrink-0 items-center rounded-lg sm:h-auto"
              aria-label={settings.storeName}
            >
              <img
                src="/logo.png"
                alt=""
                width={815}
                height={356}
                className="h-9 w-auto lg:h-14"
              />
            </Link>

            <div className="flex h-full justify-center">
              <CategoryNav />
            </div>

            {/* A phone keeps the bag and the menu button; search, wishlist and account appear as width allows and live in the drawer below that. */}
            <div className="flex items-center gap-0.5 sm:gap-1.5">
              <LanguageSwitch />
              {hotline ? (
                <a
                  href={telHref(hotline)}
                  aria-label={fill(s.nav.callHotline, {
                    number: localDigits(hotline, lang),
                  })}
                  className="grid size-11 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 sm:hidden"
                >
                  <IconPhone {...ICON} aria-hidden="true" />
                </a>
              ) : null}
              <button
                type="button"
                aria-label={searchOpen ? s.nav.closeSearch : s.nav.openSearch}
                aria-expanded={searchOpen}
                aria-controls="header-search"
                onClick={() => setSearchOpen((value) => !value)}
                className={`hidden size-11 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 sm:grid sm:size-9 ${searchOpen ? "bg-slate-100" : ""}`}
              >
                {searchOpen ? (
                  <IconX {...ICON} aria-hidden="true" />
                ) : (
                  <IconSearch {...ICON} aria-hidden="true" />
                )}
              </button>
              <Link
                href="/wishlist"
                aria-label={fill(s.saved.wishlistCount, {
                  count: wishCount.toLocaleString(locale),
                })}
                className="relative hidden size-11 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 sm:grid sm:size-9"
              >
                <IconHeart {...ICON} aria-hidden="true" />
                {wishCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -inset-e-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white"
                  >
                    {wishCount.toLocaleString(locale)}
                  </span>
                ) : null}
              </Link>
              {settings.customerLogin && customer !== undefined ? (
                <Link
                  href={customer ? "/account" : "/login"}
                  aria-label={customer ? s.nav.yourAccount : s.nav.signIn}
                  className="hidden size-11 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 sm:grid sm:size-9"
                >
                  <IconUser {...ICON} aria-hidden="true" />
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label={
                  cartCount > 0
                    ? fill(s.nav.itemsInCart, {
                        count: cartCount.toLocaleString(locale),
                      })
                    : s.nav.viewCart
                }
                className="relative ms-1 inline-flex size-11 items-center justify-center gap-1.5 rounded-full bg-emerald-50 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 sm:h-9 sm:w-auto sm:px-3"
              >
                <IconShoppingBag {...ICON} aria-hidden="true" />
                <span className="hidden sm:inline">{s.nav.cart}</span>
                {cartCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -inset-e-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-emerald-600 px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white"
                  >
                    {cartCount.toLocaleString(locale)}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => openDrawer("root")}
                aria-label={s.nav.openMenu}
                className="grid size-11 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 sm:size-9 lg:hidden"
              >
                <IconMenu2 {...ICON} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {searchOpen ? (
          <div
            id="header-search"
            className="hidden border-b border-slate-200 bg-white sm:block"
          >
            <form
              role="search"
              onSubmit={submit}
              className="page-container py-3"
            >
              <label htmlFor="site-search" className="sr-only">
                {s.nav.searchLabel}
              </label>
              <div className="relative mx-auto flex max-w-2xl items-center">
                <IconSearch
                  className="pointer-events-none absolute inset-s-3.5 h-5 w-5 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="site-search"
                  ref={searchInput}
                  type="search"
                  value={query}
                  maxLength={100}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={s.shell.searchPlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pe-24 ps-11 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-600 focus:bg-white"
                />
                <button
                  type="submit"
                  className="absolute inset-e-1 top-1 inline-flex h-9 items-center rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  {s.nav.search}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </header>
    </>
  );
}
