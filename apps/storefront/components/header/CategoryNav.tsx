"use client";

import * as React from "react";
import { IconArrowRight, IconChevronRight } from "@tabler/icons-react";
import { useNav } from "@/lib/nav-context";
import { buildHeaderNav } from "@/lib/header-nav";
import type { NavNode } from "@/lib/nav-nodes";
import { localText, resolveMediaUrl } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { NavLink } from "./NavLink";

/** The header items: the admin's navigation categories (or the top-level ones), items with subcategories open a mega panel. */
export function useHeaderNav(): NavNode[] {
  const nav = useNav();
  const settings = useStoreSettings();
  return React.useMemo(() => buildHeaderNav(settings.home.nav, nav.categories), [settings.home.nav, nav.categories]);
}

/**
 * Uppercase, centered category bar (desktop, from lg). Opening is driven by state, with focus handlers paired to the pointer
 * ones, so a keyboard opens the panel too; Escape closes it. Closing waits a moment so a pointer crossing the gap between two
 * items does not flicker the panel.
 */
export function CategoryNav() {
  const items = useHeaderNav();
  const { s } = useStoreText();
  const [openKey, setOpenKey] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const scheduleClose = React.useCallback(() => {
    cancelClose();
    timer.current = setTimeout(() => setOpenKey(null), 80);
  }, [cancelClose]);
  React.useEffect(() => cancelClose, [cancelClose]);
  React.useEffect(() => {
    if (!openKey) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenKey(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openKey]);

  return (
    <nav aria-label={s.nav.primary} className="hidden h-full items-center lg:flex" onMouseLeave={scheduleClose}>
      {items.map((item) => (
        <CategoryItem
          key={item.key}
          item={item}
          open={openKey === item.key}
          onOpen={() => {
            cancelClose();
            setOpenKey(item.key);
          }}
          onClose={scheduleClose}
          onNavigate={() => setOpenKey(null)}
        />
      ))}
    </nav>
  );
}

const topLink = (open: boolean) =>
  `relative flex h-full items-center px-4 text-sm font-semibold uppercase tracking-widest transition-colors ${
    open ? "text-white" : "text-white/80 hover:text-white"
  }`;

function CategoryItem({ item, open, onOpen, onClose, onNavigate }: { item: NavNode; open: boolean; onOpen: () => void; onClose: () => void; onNavigate: () => void }) {
  const { lang } = useStoreText();
  const panelId = React.useId();
  const label = localText(item.label, lang);
  if (item.children.length === 0) {
    return (
      <NavLink href={item.href} className={`${topLink(false)} hover:bg-white/5`}>
        {label}
      </NavLink>
    );
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover opens the panel; keyboard users get the same through onFocus on the link inside
    <div
      className="flex h-full items-center"
      onMouseEnter={onOpen}
      onFocus={onOpen}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onClose();
      }}
    >
      <NavLink href={item.href} className={`${topLink(open)} ${open ? "bg-white/10" : ""}`} aria-expanded={open} aria-controls={open ? panelId : undefined}>
        {label}
        {/* Caret: a white notch rising from the panel into the green bar, pointing at the open item. */}
        {open ? <span aria-hidden="true" className="absolute inset-x-0 bottom-0 mx-auto size-0 border-x-[8px] border-b-[8px] border-x-transparent border-b-white" /> : null}
      </NavLink>
      {open ? <MegaPanel id={panelId} item={item} onNavigate={onNavigate} /> : null}
    </div>
  );
}

/**
 * The panel hangs from the header bar and spans the page container, so its edges line up with the logo and the icons and it never
 * overhangs the viewport. Left: the category picture with its name. Right: subcategories in columns (bold group title, indented
 * leaves with a hover arrow) and a "shop all" strip. The last row of the white card is rounded and carries the shadow; it sits above
 * the page (z-50) and hides nothing but the content it covers.
 */
function MegaPanel({ id, item, onNavigate }: { id: string; item: NavNode; onNavigate: () => void }) {
  const { lang, s } = useStoreText();
  const label = localText(item.label, lang);
  const columns = item.children.length >= 3 ? "grid-cols-3" : "grid-cols-2";
  // Categories without a third level read as one tidy list; with one, each group gets a title and its own list.
  const flat = item.children.every((group) => group.children.length === 0);
  return (
    <div id={id} className="mega-enter absolute inset-x-(--spacing-gutter) top-full z-50 overflow-hidden rounded-b-2xl bg-white shadow-[0_24px_48px_-12px_rgb(15_23_42/0.28)] ring-1 ring-slate-900/5">
      <div className="grid grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
        <FeatureTile item={item} onNavigate={onNavigate} />
        <div className="flex min-w-0 flex-col">
          {flat ? (
            <ul className={`grid flex-1 content-start gap-x-8 p-5 ${columns}`}>
              {item.children.map((group) => (
                <li key={group.key}>
                  <NavLink href={group.href} onClick={onNavigate} className="group/item flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-[0.9375rem] font-semibold text-slate-800 transition-colors hover:bg-emerald-50 hover:text-emerald-800">
                    <span className="truncate">{localText(group.label, lang)}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {group.count !== null ? <span className="text-xs font-medium text-slate-500">{group.count.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}</span> : null}
                      <IconChevronRight aria-hidden="true" className="h-4 w-4 -translate-x-1 text-emerald-600 opacity-0 transition-all group-hover/item:translate-x-0 group-hover/item:opacity-100 rtl:rotate-180" />
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          ) : (
          <div className={`grid flex-1 content-start gap-x-8 gap-y-6 p-7 ${columns}`}>
            {item.children.map((group) => (
              <div key={group.key} className="min-w-0">
                <NavLink href={group.href} onClick={onNavigate} className="group flex min-h-9 items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <span className="truncate text-[0.9375rem] font-bold text-slate-900 transition-colors group-hover:text-emerald-700">{localText(group.label, lang)}</span>
                  {group.count !== null ? <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{group.count.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}</span> : null}
                </NavLink>
                {group.children.length > 0 ? (
                  <ul className="mt-1.5 space-y-0.5">
                    {group.children.map((leaf) => (
                      <li key={leaf.key}>
                        <NavLink href={leaf.href} onClick={onNavigate} className="group/item -mx-2 flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 text-sm text-slate-600 transition-colors hover:bg-emerald-50 hover:text-emerald-800">
                          <span className="truncate">{localText(leaf.label, lang)}</span>
                          <IconChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 -translate-x-1 text-emerald-600 opacity-0 transition-all group-hover/item:translate-x-0 group-hover/item:opacity-100 rtl:rotate-180" />
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
          )}
          <NavLink href={item.href} onClick={onNavigate} className="group flex min-h-12 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-7 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800">
            <span>{fill(s.nav.seeAll, { count: (item.count ?? 0).toLocaleString(lang === "bn" ? "bn-BD" : "en-US") })} - {label}</span>
            <IconArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
          </NavLink>
        </div>
      </div>
    </div>
  );
}

const TILE_VARIANTS = [
  { angle: "160deg", glow: "20% 15%" },
  { angle: "200deg", glow: "80% 20%" },
  { angle: "145deg", glow: "70% 35%" },
  { angle: "185deg", glow: "25% 30%" },
];

/** Left tile of the panel: a designed gradient (always painted), the category's own picture on top when there is one. */
function FeatureTile({ item, onNavigate }: { item: NavNode; onNavigate: () => void }) {
  const { lang, s } = useStoreText();
  const label = localText(item.label, lang);
  const tree = useNav().categories;
  const image = React.useMemo(() => {
    const id = item.key.replace("category:", "");
    const walk = (nodes: typeof tree): string | null => {
      for (const node of nodes) {
        if (node.id === id) return node.imageUrl;
        const inner = walk(node.children);
        if (inner) return inner;
      }
      return null;
    };
    return resolveMediaUrl(walk(tree));
  }, [item.key, tree]);
  let hash = 0;
  for (const ch of label) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const variant = TILE_VARIANTS[hash % TILE_VARIANTS.length] ?? TILE_VARIANTS[0]!;
  return (
    <NavLink href={item.href} onClick={onNavigate} tabIndex={-1} aria-hidden="true" className="group relative block min-h-64 overflow-hidden bg-emerald-600">
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle at ${variant.glow}, color-mix(in srgb, var(--color-emerald-400) 70%, transparent), transparent 60%), linear-gradient(${variant.angle}, var(--color-emerald-500) 0%, var(--color-emerald-600) 40%, var(--color-emerald-950) 100%)`,
        }}
      />
      <div aria-hidden="true" className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(45deg, #fff 0 1px, transparent 1px 8px)" }} />
      {image ? <img src={image} alt="" width={304} height={288} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : null}
      <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-6">
        <p className="mb-1 text-xs font-bold uppercase tracking-widest text-white/75">{s.nav.explore}</p>
        <p className="text-2xl font-bold leading-tight text-white">{label}</p>
        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
          {s.nav.shopAll}
          <IconArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
        </span>
      </div>
    </NavLink>
  );
}
