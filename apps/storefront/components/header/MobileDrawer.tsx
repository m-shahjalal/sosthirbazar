"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChevronLeft, IconChevronRight, IconPackage, IconUser, IconX } from "@tabler/icons-react";
import { useAccount } from "@/lib/account-context";
import { useNav } from "@/lib/nav-context";
import { categoryNodes, menuNodes, type NavNode } from "@/lib/nav-nodes";
import { useNavUi } from "@/lib/nav-ui";
import { localText } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { LanguageSwitch } from "./LanguageSwitch";
import { NavLink } from "./NavLink";

/** A drill-down drawer: the main menu and the categories, one level at a time with a back control. */
export function MobileDrawer() {
  const { drawerOpen, drawerView, closeDrawer } = useNavUi();
  const nav = useNav();
  const settings = useStoreSettings();
  const { customer } = useAccount();
  const { lang, s } = useStoreText();
  const pathname = usePathname();
  const [stack, setStack] = React.useState<NavNode[]>([]);
  const panel = React.useRef<HTMLDivElement>(null);
  const categories = React.useMemo(() => categoryNodes(nav.categories), [nav.categories]);
  const rootNodes = React.useMemo(() => menuNodes(nav.main), [nav.main]);

  React.useEffect(() => {
    if (!drawerOpen) return;
    setStack(
      drawerView === "categories"
        ? [{ key: "categories", label: { bn: s.nav.allCategories, en: null }, href: "/c", badge: null, count: null, children: categories }]
        : [],
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen, drawerView]);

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
        const items = Array.from(panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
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

  const current = stack[stack.length - 1];
  const list = current ? current.children : rootNodes;
  const parent = stack[stack.length - 2];
  const row = "flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 text-start text-base font-medium text-slate-800 hover:bg-slate-50";

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 bg-slate-900/45" onClick={closeDrawer} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={s.nav.mobile}
        className="absolute inset-y-0 start-0 flex w-[min(22rem,88vw)] flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-2 py-2">
          {current ? (
            <button
              type="button"
              onClick={() => setStack((value) => value.slice(0, -1))}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold text-slate-800 hover:bg-slate-100"
            >
              <IconChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
              {parent ? fill(s.nav.backTo, { name: localText(parent.label, lang) }) : s.nav.back}
            </button>
          ) : (
            <img src="/logo.png" alt={settings.storeName} width={92} height={40} className="ms-2 h-10 w-auto" />
          )}
          <button
            type="button"
            onClick={closeDrawer}
            aria-label={s.nav.closeMenu}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100"
          >
            <IconX className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label={s.nav.mobile} className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {current ? <p className="px-3 py-2 text-sm font-semibold text-slate-600">{localText(current.label, lang)}</p> : null}
          <ul>
            {current ? (
              <li>
                <NavLink href={current.href} className={`${row} font-semibold text-emerald-700`}>
                  {current.count === null ? s.nav.shopAll : fill(s.nav.seeAll, { count: current.count.toLocaleString(lang === "bn" ? "bn-BD" : "en-US") })}
                </NavLink>
              </li>
            ) : (
              <li>
                <button type="button" className={row} onClick={() => setStack([{ key: "categories", label: { bn: s.nav.allCategories, en: null }, href: "/c", badge: null, count: null, children: categories }])}>
                  <span>{s.nav.allCategories}</span>
                  <IconChevronRight className="h-5 w-5 text-slate-500 rtl:rotate-180" aria-hidden="true" />
                </button>
              </li>
            )}
            {list.map((node) => (
              <li key={node.key}>
                {node.children.length > 0 ? (
                  <button
                    type="button"
                    aria-label={fill(s.nav.expand, { name: localText(node.label, lang) })}
                    className={row}
                    onClick={() => setStack((value) => [...value, node])}
                  >
                    <span>{localText(node.label, lang)}</span>
                    <IconChevronRight className="h-5 w-5 text-slate-500 rtl:rotate-180" aria-hidden="true" />
                  </button>
                ) : (
                  <NavLink href={node.href} className={row}>
                    <span>{localText(node.label, lang)}</span>
                    {node.badge ? (
                      <span className="rounded-full bg-[var(--color-accent)] px-2 py-0.5 text-xs font-bold text-white">{localText(node.badge, lang)}</span>
                    ) : node.count !== null ? (
                      <span className="text-sm text-slate-600">{node.count.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}</span>
                    ) : null}
                  </NavLink>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-1 border-t border-slate-200 px-2 py-3">
          <Link href="/track" className={row}>
            <span className="inline-flex items-center gap-2">
              <IconPackage className="h-5 w-5" aria-hidden="true" />
              {s.nav.trackOrder}
            </span>
          </Link>
          {settings.customerLogin && customer !== undefined ? (
            <Link href={customer ? "/account" : "/login"} className={row}>
              <span className="inline-flex items-center gap-2">
                <IconUser className="h-5 w-5" aria-hidden="true" />
                {customer ? s.nav.myOrders : s.nav.signIn}
              </span>
            </Link>
          ) : null}
          <LanguageSwitch className="w-full" />
        </div>
      </div>
    </div>
  );
}
