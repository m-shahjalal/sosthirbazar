"use client";

import { categoryHref } from "@/lib/category-tree";
import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandLinkedin,
  IconBrandTiktok,
  IconBrandWhatsapp,
  IconBrandX,
  IconBrandYoutube,
  IconMail,
  IconMapPin,
  IconPhoneCall,
} from "@tabler/icons-react";
import { NavLink } from "@/components/header/nav-link";
import { useNav } from "@/lib/nav-context";
import { localText } from "@/lib/storefront-api";
import { hasThirdPartyTrackers, trackingConfigFrom } from "@/lib/tracking/config";
import { openConsentPrompt } from "@/lib/tracking";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { localDigits, telHref } from "@/lib/text-utils";

const YEAR = new Date().getFullYear();

const SOCIAL = {
  facebook: { label: "Facebook", Icon: IconBrandFacebook },
  instagram: { label: "Instagram", Icon: IconBrandInstagram },
  youtube: { label: "YouTube", Icon: IconBrandYoutube },
  tiktok: { label: "TikTok", Icon: IconBrandTiktok },
  x: { label: "X", Icon: IconBrandX },
  linkedin: { label: "LinkedIn", Icon: IconBrandLinkedin },
} as const;

/** Digits only, with the country code, for wa.me. */
const whatsappLink = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return `https://wa.me/${digits.startsWith("0") ? `88${digits}` : digits}`;
};

/**
 * Dark band that ends the page (same structure as the Belmonte shop: brand and social, link columns, bottom bar), filled
 * from the admin: about text, social links, contacts, categories and the footer menu.
 */
export function Footer() {
  const nav = useNav();
  const settings = useStoreSettings();
  const { info } = settings.home;
  const { lang, s } = useStoreText();
  const trackingConfig = trackingConfigFrom(settings);
  const askConsent = trackingConfig.requireConsent && hasThirdPartyTrackers(trackingConfig);
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const link = "inline-flex min-h-10 items-center text-sm leading-relaxed text-white/80 transition-colors hover:text-white hover:underline sm:min-h-9";
  const heading = "text-sm font-bold leading-[1.35] text-emerald-300";
  const phone = info.hotline || settings.hotline;
  const about = info.about || s.shell.footerAbout;
  const social = info.social.filter((item) => item.platform in SOCIAL);
  const columns = [
    {
      heading: s.nav.footerSupport,
      links: [
        { label: s.pages.contact, href: "/contact" },
        { label: s.nav.trackOrder, href: "/track" },
        { label: s.pages.deliveryPolicy, href: "/policies/delivery" },
      ],
    },
    {
      heading: s.nav.footerShop,
      links: [
        { label: s.shell.allProducts, href: "/products" },
        ...nav.categories.slice(0, 4).map((category) => ({ label: localText(category.name, lang), href: categoryHref(category.slug) })),
        { label: s.cart.title, href: "/cart" },
        { label: s.saved.wishlist, href: "/wishlist" },
      ],
    },
    {
      heading: s.nav.footerLegal,
      links: [
        { label: s.pages.aboutUs, href: "/about" },
        { label: s.pages.returnPolicy, href: "/policies/return" },
        { label: s.pages.privacyPolicy, href: "/policies/privacy" },
        { label: s.pages.termsPolicy, href: "/policies/terms" },
        ...nav.footer.map((item) => ({ label: localText(item.label, lang), href: item.href })),
      ],
    },
  ];
  return (
    <footer aria-label={s.nav.footerLabel} className="mt-10 bg-emerald-950 text-white/80">
      <div className="page-container grid gap-7 py-8 sm:grid-cols-2 sm:gap-10 sm:py-12 lg:grid-cols-4">
        <div className="lg:pe-6">
          <img src="/logo.png" alt={settings.storeName} width={815} height={356} className="h-14 w-auto brightness-0 invert" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed">{about}</p>
          {social.length > 0 || info.whatsapp ? (
            <ul className="mt-5 flex flex-wrap items-center gap-2.5">
              {social.map((item) => {
                const { label, Icon } = SOCIAL[item.platform as keyof typeof SOCIAL];
                return (
                  <li key={item.platform}>
                    <a
                      href={item.url}
                      aria-label={label}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="grid size-11 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-emerald-600 sm:size-9"
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </li>
                );
              })}
              {info.whatsapp ? (
                <li>
                  <a
                    href={whatsappLink(info.whatsapp)}
                    aria-label="WhatsApp"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="grid size-11 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-emerald-600 sm:size-9"
                  >
                    <IconBrandWhatsapp className="h-4 w-4" aria-hidden="true" />
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
          <ul className="mt-5 space-y-2.5 text-sm">
            {phone ? (
              <li>
                <a href={telHref(phone)} className="flex items-center gap-2 hover:text-white">
                  <IconPhoneCall className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>{fill(s.shell.hotline, { number: localDigits(phone, lang) })}</span>
                </a>
              </li>
            ) : null}
            {info.email ? (
              <li>
                <a href={`mailto:${info.email}`} className="flex items-center gap-2 break-all hover:text-white">
                  <IconMail className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>{info.email}</span>
                </a>
              </li>
            ) : null}
            {info.address ? (
              <li className="flex items-start gap-2">
                <IconMapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>{info.address}</span>
              </li>
            ) : null}
          </ul>
        </div>
        {columns.map((column) => (
          <div key={column.heading}>
            <h2 className={heading}>{column.heading}</h2>
            <ul className="mt-1.5 sm:mt-3">
              {column.links.map((item) => (
                <li key={`${item.href}-${item.label}`}>
                  <NavLink href={item.href} className={link}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="page-container flex flex-wrap items-center justify-between gap-3 py-4 text-xs leading-relaxed text-white/70 sm:py-5">
          <span>{fill(s.nav.copyright, { year: YEAR.toLocaleString(locale, { useGrouping: false }), name: settings.storeName })}</span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-white/70">
            {askConsent ? (
              <button type="button" onClick={openConsentPrompt} className="underline underline-offset-2 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                {s.consent.manage}
              </button>
            ) : null}
            {s.shell.footerDelivery}
          </span>
        </div>
      </div>
    </footer>
  );
}
