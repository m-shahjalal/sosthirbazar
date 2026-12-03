"use client";

import Link from "next/link";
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
import { NavLink } from "@/components/header/NavLink";
import { useNav } from "@/lib/nav-context";
import { localText } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";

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
 * from the admin: about text, social links, contacts, categories and the footer menu. Room is kept for the phone bottom nav.
 */
export function Footer() {
  const nav = useNav();
  const settings = useStoreSettings();
  const { info } = settings.home;
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const link = "inline-flex min-h-11 items-center text-sm text-white/75 transition-colors hover:text-white hover:underline sm:min-h-9";
  const heading = "text-xs font-bold uppercase tracking-[0.12em] text-emerald-300";
  const phone = info.hotline || settings.hotline;
  const about = info.about || s.shell.footerAbout;
  const social = info.social.filter((item) => item.platform in SOCIAL);
  return (
    <footer aria-label={s.nav.footerLabel} className="mt-12 bg-emerald-950 pb-20 text-white/75 lg:pb-0">
      <div className="page-container grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:pe-6">
          <img src="/logo.png" alt={settings.storeName} width={92} height={40} className="h-10 w-auto rounded-md bg-white p-1" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">{about}</p>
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
        </div>
        <div>
          <h2 className={heading}>{s.nav.footerCategories}</h2>
          <ul className="mt-3">
            {nav.categories.slice(0, 6).map((category) => (
              <li key={category.id}>
                <Link href={`/c/${category.path}`} className={link}>
                  {localText(category.name, lang)}
                </Link>
              </li>
            ))}
            {nav.categories.length === 0 ? <li className="text-sm">{s.nav.noCategories}</li> : null}
          </ul>
        </div>
        <div>
          <h2 className={heading}>{s.nav.footerHelp}</h2>
          <ul className="mt-3">
            <li>
              <Link href="/contact" className={link}>
                {s.shell.footerContact}
              </Link>
            </li>
            {nav.footer.map((item) => (
              <li key={item.id}>
                <NavLink href={item.href} className={link}>
                  {localText(item.label, lang)}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className={heading}>{s.shell.footerContact}</h2>
          <ul className="mt-3 space-y-2.5 text-sm">
            {phone ? (
              <li>
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-2 hover:text-white">
                  <IconPhoneCall className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>{fill(s.shell.hotline, { number: phone })}</span>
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
            <li className="text-white/60">{s.shell.footerDelivery}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="page-container py-5 text-center text-xs text-white/60">
          {fill(s.nav.copyright, { year: YEAR.toLocaleString(locale, { useGrouping: false }), name: settings.storeName })}
        </div>
      </div>
    </footer>
  );
}
