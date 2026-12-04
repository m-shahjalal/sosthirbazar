"use client";

import * as React from "react";
import Link from "next/link";
import { IconBrandFacebook, IconBrandWhatsapp, IconCheck, IconLink } from "@tabler/icons-react";
import { facebookShareUrl, whatsappShareUrl } from "@/lib/share";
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
              <Link href="/policies/delivery" className="mt-1 inline-flex min-h-8 items-center font-semibold text-emerald-700 hover:underline">
                {s.product.deliveryPolicy}
              </Link>
            </div>
            <div>
              <h3 className="mb-1 font-bold text-slate-900">{s.product.returnHeading}</h3>
              <p>{s.shell.easyReturn}</p>
              <Link href="/policies/return" className="mt-1 inline-flex min-h-8 items-center font-semibold text-emerald-700 hover:underline">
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

/** Copy link, Facebook and WhatsApp. The page URL is read after mount so server and client markup match. */
export function ShareButtons({ name }: { name: string }) {
  const { s } = useStoreText();
  const [url, setUrl] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => setUrl(window.location.href), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the other two buttons still work
    }
  }
  const button = "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-slate-600">{s.product.share}</span>
      <button type="button" onClick={copy} className={button}>
        {copied ? <IconCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <IconLink className="h-4 w-4" aria-hidden="true" />}
        {copied ? s.product.copied : s.product.copyLink}
      </button>
      <span role="status" className="sr-only">
        {copied ? s.product.copied : ""}
      </span>
      {url ? (
        <>
          <a href={facebookShareUrl(url)} target="_blank" rel="noopener noreferrer" aria-label={s.product.shareFacebook} className={button}>
            <IconBrandFacebook className="h-4 w-4 text-blue-700" aria-hidden="true" />
            Facebook
          </a>
          <a href={whatsappShareUrl(url, name)} target="_blank" rel="noopener noreferrer" aria-label={s.product.shareWhatsapp} className={button}>
            <IconBrandWhatsapp className="h-4 w-4 text-green-700" aria-hidden="true" />
            WhatsApp
          </a>
        </>
      ) : null}
    </div>
  );
}
