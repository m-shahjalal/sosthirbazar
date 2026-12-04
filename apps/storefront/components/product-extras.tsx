"use client";

import * as React from "react";
import Link from "next/link";
import { IconBrandFacebook, IconBrandWhatsapp, IconCheck, IconLink, IconShare } from "@tabler/icons-react";
import { canNativeShare, facebookShareUrl, whatsappShareUrl } from "@/lib/share";
import { useStoreSettings } from "@/lib/store-settings";
import { formatBdt, type StorefrontProductDetail } from "@/lib/storefront-api";
import { fill, pick, useStoreText } from "@/lib/text";

type TabId = "description" | "details" | "delivery";

/** Description, specifications and variations, and delivery and return information from the store settings. */
export function ProductTabs({ product }: { product: StorefrontProductDetail }) {
  const { lang, s } = useStoreText();
  const settings = useStoreSettings();
  const [active, setActive] = React.useState<TabId>("description");
  const tabs: { id: TabId; label: string }[] = [
    { id: "description", label: s.product.tabDescription },
    { id: "details", label: s.product.tabDetails },
    { id: "delivery", label: s.product.tabDelivery },
  ];
  const refs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (!next) return;
    setActive(next.id);
    refs.current[next.id]?.focus();
  }

  const body = product.description ?? product.shortDescription;
  const row = "flex justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0";

  return (
    <section className="mt-8 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-8">
      <div role="tablist" aria-label={s.product.tabsLabel} className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold ${active === tab.id ? "border-emerald-600 text-emerald-700" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} className="pt-5">
        {active === "description" ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{body || s.product.noDescription}</p>
        ) : null}

        {active === "details" ? (
          <div className="space-y-6">
            <dl>
              <div className={row}>
                <dt className="text-slate-500">{s.product.category}</dt>
                <dd className="font-medium text-slate-900">{product.categoryName}</dd>
              </div>
              {product.attributes.map((attribute) => (
                <div key={`${attribute.id}-${attribute.valueId}`} className={row}>
                  <dt className="text-slate-500">{pick(lang, attribute.nameBn, attribute.nameEn)}</dt>
                  <dd className="font-medium text-slate-900">{pick(lang, attribute.labelBn, attribute.labelEn)}</dd>
                </div>
              ))}
            </dl>
            {product.variants.length > 1 ? (
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-900">{s.product.variations}</h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-80 text-start text-sm">
                    <thead>
                      <tr className="text-xs text-slate-500">
                        <th scope="col" className="py-2 pe-3 text-start font-semibold">{s.product.variations}</th>
                        <th scope="col" className="py-2 pe-3 text-start font-semibold">{s.product.packSize}</th>
                        <th scope="col" className="py-2 pe-3 text-start font-semibold">{s.product.price}</th>
                        <th scope="col" className="py-2 text-start font-semibold">{s.product.stock}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {product.variants.map((variant) => (
                        <tr key={variant.id} className="border-t border-slate-100">
                          <td className="py-2 pe-3 font-medium text-slate-900">{pick(lang, variant.titleBn, variant.titleEn)}</td>
                          <td className="py-2 pe-3 text-slate-700">{pick(lang, variant.unitLabelBn, variant.unitLabelEn)}</td>
                          <td className="py-2 pe-3 text-slate-900">{formatBdt(variant.price, lang)}</td>
                          <td className="py-2 text-slate-700">{variant.inStock ? s.variant.inStock : s.variant.outOfStock}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {active === "delivery" ? (
          <div className="space-y-5 text-sm leading-relaxed text-slate-700">
            <div>
              <h3 className="mb-1 font-bold text-slate-900">{s.product.deliveryHeading}</h3>
              <p>{s.shell.homeDelivery}</p>
              {settings.freeDeliveryText ? <p className="mt-1">{fill(s.product.deliveryFree, { text: settings.freeDeliveryText })}</p> : null}
              <Link href="/policies/delivery" className="mt-1 inline-flex min-h-11 items-center font-semibold text-emerald-700 hover:underline">
                {s.product.deliveryPolicy}
              </Link>
            </div>
            <div>
              <h3 className="mb-1 font-bold text-slate-900">{s.product.returnHeading}</h3>
              <p>{s.shell.easyReturn}</p>
              <Link href="/policies/return" className="mt-1 inline-flex min-h-11 items-center font-semibold text-emerald-700 hover:underline">
                {s.product.returnPolicy}
              </Link>
            </div>
            {settings.hotline ? <p>{fill(s.product.needHelp, { hotline: settings.hotline })}</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * One Share button. Where the browser can share (phones), it opens the system share sheet. Elsewhere it opens a small menu with
 * copy link, WhatsApp and Facebook. The page URL is read on click so server and client markup match.
 */
export function ShareButton({ name }: { name: string }) {
  const { s } = useStoreText();
  const [native, setNative] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [url, setUrl] = React.useState("");
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => setNative(canNativeShare(navigator)), []);

  React.useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: WhatsApp and Facebook are still in the menu
    }
  }

  async function onClick() {
    if (native) {
      try {
        await navigator.share({ title: name, url: window.location.href });
      } catch (error) {
        // Closing the share sheet is not a failure; anything else falls back to copying the link.
        if (!(error instanceof DOMException && error.name === "AbortError")) await copy();
      }
      return;
    }
    setUrl(window.location.href);
    setOpen((value) => !value);
  }

  const item = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-sm font-semibold text-slate-700 hover:bg-slate-50";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={onClick}
        aria-haspopup={native ? undefined : "menu"}
        aria-expanded={native ? undefined : open}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <IconShare className="h-4 w-4" aria-hidden="true" />
        {s.product.share}
      </button>
      <span role="status" className="sr-only">
        {copied ? s.product.copied : ""}
      </span>
      {open && url ? (
        <div role="menu" className="absolute bottom-full start-0 z-20 mb-1 w-60 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          <button type="button" role="menuitem" onClick={copy} className={item}>
            {copied ? <IconCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <IconLink className="h-4 w-4" aria-hidden="true" />}
            {copied ? s.product.copied : s.product.copyLink}
          </button>
          <a role="menuitem" href={whatsappShareUrl(url, name)} target="_blank" rel="noopener noreferrer" className={item}>
            <IconBrandWhatsapp className="h-4 w-4 text-green-700" aria-hidden="true" />
            {s.product.shareWhatsapp}
          </a>
          <a role="menuitem" href={facebookShareUrl(url)} target="_blank" rel="noopener noreferrer" className={item}>
            <IconBrandFacebook className="h-4 w-4 text-blue-700" aria-hidden="true" />
            {s.product.shareFacebook}
          </a>
        </div>
      ) : null}
    </div>
  );
}
