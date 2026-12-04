"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconHeart,
  IconPhone,
  IconSearch,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/lib/account-context";
import { type NavNode } from "@/lib/nav-nodes";
import { useWishlist } from "@/lib/saved-store";
import { useNavUi } from "@/lib/nav-ui";
import { localText } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { localDigits, telHref } from "@/lib/text-utils";
import { LanguageSwitch } from "./language-switch";
import { NavLink } from "./nav-link";
import { useHeaderNav } from "./category-nav";

/**
 * The menu on a phone, as in the Belmonte shop: everything the bar drops on a small screen (search, wishlist, account,
 * language) on top, then the header navigation laid out flat and indented (a parent that must be expanded first hides what
 * the panel exists to show), then the site pages.
 */
export function MobileDrawer() {
  const { drawerOpen, closeDrawer } = useNavUi();
  const items = useHeaderNav();
  const router = useRouter();
  const wishCount = useWishlist().slugs.length;
  const [query, setQuery] = React.useState("");
  const settings = useStoreSettings();
  const { customer } = useAccount();
  const { lang, s } = useStoreText();
  const pathname = usePathname();
  const panel = React.useRef<HTMLDivElement>(null);

  // Navigating closes the drawer; Esc closes it and the page behind does not scroll.
  React.useEffect(() => {
    closeDrawer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  React.useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button, a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
      if (event.key === "Tab" && panel.current) {
        const items = Array.from(
          panel.current.querySelectorAll<HTMLElement>(
            "a[href], button:not([disabled])",
          ),
        );
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const hotline = settings.home.info.hotline || settings.hotline;
  const pages = [
    { href: "/", label: s.pages.home },
    { href: "/products", label: s.shell.allProducts },
    { href: "/about", label: s.pages.aboutUs },
    { href: "/contact", label: s.pages.contact },
    { href: "/track", label: s.nav.trackOrder },
  ];
  const outlined =
    "flex h-11 items-center justify-center gap-2 rounded-full border border-slate-200 text-sm font-semibold text-slate-800";
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    closeDrawer();
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  };

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        className="absolute inset-0 bg-slate-900/45"
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={s.nav.mobile}
        className="absolute inset-y-0 inset-s-0 flex w-[86%] max-w-sm flex-col overflow-y-auto bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
          <h2 className="text-base font-bold text-slate-900">{s.nav.browse}</h2>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label={s.nav.closeMenu}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100"
          >
            <IconX className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-3 px-4 py-4">
          <form
            role="search"
            onSubmit={submit}
            className="flex items-center gap-2"
          >
            <label htmlFor="drawer-search" className="sr-only">
              {s.nav.searchLabel}
            </label>
            <div className="relative flex-1">
              <IconSearch
                className="pointer-events-none absolute inset-s-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="drawer-search"
                type="search"
                value={query}
                maxLength={100}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={s.shell.searchPlaceholder}
                className="h-11 w-full rounded-full border border-slate-300 bg-slate-50 pe-4 ps-10 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-600 focus:bg-white"
              />
            </div>
            <Link
              href="/wishlist"
              aria-label={fill(s.saved.wishlistCount, {
                count: wishCount.toLocaleString(locale),
              })}
              className="relative grid size-11 shrink-0 place-items-center rounded-full border border-slate-200"
            >
              <IconHeart size={20} stroke={1.75} aria-hidden="true" />
              {wishCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute -inset-e-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white"
                >
                  {wishCount.toLocaleString(locale)}
                </span>
              ) : null}
            </Link>
          </form>
          {settings.customerLogin && customer !== undefined ? (
            <Link href={customer ? "/account" : "/login"} className={outlined}>
              <IconUser size={20} stroke={1.75} aria-hidden="true" />
              {customer ? s.nav.yourAccount : s.nav.signIn}
            </Link>
          ) : null}
          {hotline ? (
            <a href={telHref(hotline)} className={outlined}>
              <IconPhone size={20} stroke={1.75} aria-hidden="true" />
              {fill(s.nav.callHotline, { number: localDigits(hotline, lang) })}
            </a>
          ) : null}
          <LanguageSwitch
            showLabel
            className="w-full justify-center border border-slate-200"
          />
        </div>

        <nav aria-label={s.nav.mobile} className="px-4 pb-6">
          {items.map((item) => (
            <DrawerItem key={item.key} node={item} depth={0} />
          ))}
          {items.length > 0 ? (
            <hr className="my-4 border-t border-slate-200" />
          ) : null}
          {pages.map((page) => (
            <Link
              key={page.href}
              href={page.href}
              className="flex min-h-11 items-center text-[0.8125rem] font-semibold text-slate-600 hover:text-slate-900"
            >
              {page.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}

function DrawerItem({ node, depth }: { node: NavNode; depth: number }) {
  const { lang } = useStoreText();
  const tone =
    depth === 0
      ? "text-[0.8125rem] font-extrabold uppercase text-slate-900"
      : depth === 1
        ? "text-xs font-semibold text-slate-800 hover:text-accent"
        : "text-xs font-normal text-slate-600 hover:text-slate-900";
  return (
    <>
      <NavLink
        href={node.href}
        className={`flex min-h-11 items-center ${tone}`}
        style={{ paddingInlineStart: `${depth * 14}px` }}
      >
        {localText(node.label, lang)}
      </NavLink>
      {node.children.map((child) => (
        <DrawerItem key={child.key} node={child} depth={depth + 1} />
      ))}
    </>
  );
}
