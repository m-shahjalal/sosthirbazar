"use client";

import * as React from "react";
import { IconChevronRight } from "@tabler/icons-react";
import { type NavNode } from "@/lib/nav-nodes";
import { localText } from "@/lib/storefront-api";
import { fill, useStoreText } from "@/lib/text";
import { NavLink } from "./NavLink";

interface MegaMenuProps {
  id: string;
  node: NavNode;
  /** Called after a link is chosen so the nav closes the panel. */
  onNavigate: () => void;
}

/**
 * A panel of two levels: the node's children on the left, the grandchildren of the active one on the right (rendered only
 * for the active one). Arrow keys move through the lists, Right enters the second level and Left comes back.
 */
export function MegaMenu({ id, node, onNavigate }: MegaMenuProps) {
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const [activeKey, setActiveKey] = React.useState(node.children[0]?.key ?? "");
  const panel = React.useRef<HTMLDivElement>(null);
  const active = node.children.find((child) => child.key === activeKey) ?? node.children[0];

  const focusables = (selector: string) => Array.from(panel.current?.querySelectorAll<HTMLElement>(selector) ?? []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const level = target.closest("[data-level]")?.getAttribute("data-level");
    if (!level) return;
    const list = focusables(`[data-level="${level}"] a`);
    const index = list.indexOf(target as HTMLElement);
    const move = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "ArrowRight" && level === "1") {
      const first = focusables('[data-level="2"] a')[0];
      if (first) {
        event.preventDefault();
        first.focus();
      }
    } else if (event.key === "ArrowLeft" && level === "2") {
      event.preventDefault();
      focusables('[data-level="1"] a').find((link) => link.dataset.key === active?.key)?.focus();
    }
  };

  return (
    <div
      ref={panel}
      id={id}
      role="region"
      aria-label={fill(s.nav.submenu, { name: localText(node.label, lang) })}
      onKeyDown={onKeyDown}
      className="absolute inset-x-0 top-full border-b border-slate-200 bg-white shadow-lg"
    >
      <div className="page-container grid grid-cols-[18rem_1fr] gap-6 py-5">
        <ul data-level="1" className="space-y-0.5 border-e border-slate-100 pe-4">
          {node.children.map((child) => (
            <li key={child.key}>
              <NavLink
                href={child.href}
                data-key={child.key}
                onClick={onNavigate}
                onPointerEnter={() => setActiveKey(child.key)}
                onFocus={() => setActiveKey(child.key)}
                aria-current={child.key === active?.key ? "true" : undefined}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-[0.9375rem] font-medium transition ${
                  child.key === active?.key ? "bg-emerald-50 text-emerald-700" : "text-slate-800 hover:bg-slate-50"
                }`}
              >
                <span>{localText(child.label, lang)}</span>
                {child.children.length > 0 ? <IconChevronRight className="h-4 w-4 text-slate-400 rtl:rotate-180" aria-hidden="true" /> : null}
              </NavLink>
            </li>
          ))}
        </ul>
        {active ? (
          <div>
            <p className="mb-2 px-3 text-sm font-semibold text-slate-500">{localText(active.label, lang)}</p>
            <ul data-level="2" className="grid grid-cols-2 gap-x-6 gap-y-0.5 lg:grid-cols-3">
              <li className="col-span-full">
                <NavLink
                  href={active.href}
                  onClick={onNavigate}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-[0.9375rem] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  {active.count === null
                    ? fill(s.nav.shopAll, {})
                    : fill(s.nav.seeAll, { count: active.count.toLocaleString(locale) })}
                </NavLink>
              </li>
              {active.children.map((child) => (
                <li key={child.key}>
                  <NavLink
                    href={child.href}
                    onClick={onNavigate}
                    className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-[0.9375rem] text-slate-700 transition hover:bg-slate-50 hover:text-emerald-700"
                  >
                    <span>{localText(child.label, lang)}</span>
                    {child.count !== null ? <span className="text-sm text-slate-500">{child.count.toLocaleString(locale)}</span> : null}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
