"use client";

import * as React from "react";
import { IconChevronDown } from "@tabler/icons-react";
import { categoryNodes, menuNodes, type NavNode } from "@/lib/nav-nodes";
import { useNav } from "@/lib/nav-context";
import { localText, type NavCategory } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { useStoreText } from "@/lib/text";
import { MegaMenu } from "./MegaMenu";
import { NavLink } from "./NavLink";

const HOVER_INTENT_MS = 150;

/** "Shop all" (the category tree) followed by the admin's main menu. A node with children opens a mega menu panel. */
export function PrimaryNav() {
  const nav = useNav();
  const { lang, s } = useStoreText();
  const [openKey, setOpenKey] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = React.useRef<HTMLElement>(null);
  const id = React.useId();

  const settings = useStoreSettings();
  const shopAll: NavNode = {
    key: "shop-all",
    label: { bn: s.nav.shopAll, en: null },
    href: "/c",
    badge: null,
    count: null,
    children: categoryNodes(nav.categories),
  };
  // The admin picks up to 5 categories for the header (Storefront > Navigation). Without a pick the old layout stays.
  const byId = new Map<string, NavCategory>();
  const walk = (items: NavCategory[]) => items.forEach((item) => (byId.set(item.id, item), walk(item.children)));
  walk(nav.categories);
  const picked = categoryNodes(settings.home.nav.map((row) => byId.get(row.id)).filter((row): row is NavCategory => Boolean(row)));
  const nodes = picked.length > 0 ? picked : [shopAll, ...menuNodes(nav.main)].filter((node) => node.key !== "shop-all" || node.children.length > 0);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const schedule = (key: string | null) => {
    clear();
    timer.current = setTimeout(() => setOpenKey(key), HOVER_INTENT_MS);
  };
  React.useEffect(() => clear, []);

  React.useEffect(() => {
    if (!openKey) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenKey(null);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [openKey]);

  const close = (restoreFocus: boolean) => {
    const key = openKey;
    clear();
    setOpenKey(null);
    if (restoreFocus && key) root.current?.querySelector<HTMLElement>(`[data-trigger="${CSS.escape(key)}"]`)?.focus();
  };

  return (
    <nav
      ref={root}
      aria-label={s.nav.primary}
      className="relative hidden border-t border-slate-100 lg:block"
      onMouseLeave={() => schedule(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && openKey) {
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <ul className="page-container flex items-center gap-1">
        {nodes.map((node) => {
          const expandable = node.children.length > 0;
          const open = openKey === node.key;
          const panelId = `${id}-${node.key.replace(/[^a-z0-9]/gi, "")}`;
          const label = localText(node.label, lang);
          return (
            <li key={node.key} onMouseEnter={() => (expandable ? schedule(node.key) : schedule(null))}>
              {expandable ? (
                <button
                  type="button"
                  data-trigger={node.key}
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  onClick={() => {
                    clear();
                    setOpenKey(open ? null : node.key);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" && !open) {
                      event.preventDefault();
                      setOpenKey(node.key);
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-[0.9375rem] font-semibold transition ${
                    open ? "bg-emerald-50 text-emerald-700" : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  {label}
                  <IconChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
              ) : (
                <NavLink
                  href={node.href}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-[0.9375rem] font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  {label}
                  {node.badge ? (
                    <span className="rounded-full bg-[var(--color-accent)] px-1.5 py-0.5 text-[0.6875rem] font-bold leading-none text-white">
                      {localText(node.badge, lang)}
                    </span>
                  ) : null}
                </NavLink>
              )}
              {open ? <MegaMenu id={panelId} node={node} onNavigate={() => close(false)} /> : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
