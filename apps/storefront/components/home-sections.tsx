"use client";

import * as React from "react";
import {
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconCreditCard,
  IconGift,
  IconHeadset,
  IconHeart,
  IconLeaf,
  IconPhone,
  IconRefresh,
  IconShieldCheck,
  IconStar,
  IconTag,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { localText, resolveMediaUrl, type UspIcon } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { NavLink } from "./header/nav-link";
import { SafeImage } from "./safe-image";

const ICONS: Record<UspIcon, typeof IconLeaf> = {
  truck: IconTruckDelivery,
  shield: IconShieldCheck,
  leaf: IconLeaf,
  gift: IconGift,
  refresh: IconRefresh,
  headset: IconHeadset,
  clock: IconClock,
  tag: IconTag,
  heart: IconHeart,
  star: IconStar,
  card: IconCreditCard,
  phone: IconPhone,
};

/** Icon circle tints, one per item in turn: soft fill and a deep icon colour (AA on the tint). */
const TINTS = ["bg-emerald-100 text-emerald-800", "bg-amber-100 text-amber-800", "bg-sky-100 text-sky-800", "bg-rose-100 text-rose-800"];

/** The strip of selling points under the hero: icon, title and a line of text, from the admin builder. */
export function UspBar() {
  const { usp } = useStoreSettings().home.sections;
  const { lang, s } = useStoreText();
  if (!usp.enabled || usp.items.length === 0) return null;
  return (
    <section aria-label={s.shell.uspLabel} className="page-container mt-6 sm:mt-8">
      <ul className="grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-4">
        {usp.items.map((item, index) => {
          const Icon = ICONS[item.icon];
          const tint = TINTS[index % TINTS.length] ?? TINTS[0]!;
          const text = localText(item.text, lang);
          return (
            <li
              key={index}
              className="group flex flex-col items-start gap-3 border-slate-200 p-4 transition-colors odd:border-e max-lg:nth-[n+3]:border-t hover:bg-slate-50/70 sm:flex-row sm:items-center sm:gap-4 sm:p-5 lg:border-e lg:border-t-0 lg:last:border-e-0"
            >
              <span className={`inline-flex size-12 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105 ${tint}`}>
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-snug text-slate-900 sm:text-[0.9375rem]">{localText(item.title, lang)}</p>
                {text ? <p className="mt-0.5 text-xs leading-snug text-slate-600 sm:text-[0.8125rem]">{text}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Picture banners that link to a category, collection or page. */
export function PromoBanners() {
  const { banners } = useStoreSettings().home.sections;
  const { lang, s } = useStoreText();
  if (banners.length === 0) return null;
  return (
    <section aria-label={s.shell.promoLabel} className="page-container mt-8 sm:mt-10">
      <ul className={`grid gap-3 sm:gap-4 ${banners.length > 1 ? "sm:grid-cols-2" : ""} ${banners.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {banners.map((banner, index) => {
          const image = (
            <div className="aspect-[16/7] overflow-hidden rounded-2xl bg-slate-100">
              <SafeImage
                src={resolveMediaUrl(banner.image) ?? banner.image}
                alt={localText(banner.alt, lang)}
                width={800}
                height={350}
                loading="lazy"
                iconClassName="size-12"
                className="size-full object-cover"
              />
            </div>
          );
          return (
            <li key={index}>
              {banner.href ? (
                <NavLink href={banner.href} className="block overflow-hidden rounded-2xl transition hover:opacity-95">
                  {image}
                </NavLink>
              ) : (
                image
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const SLIDE_MS = 6000;

/** Hero slider: full width picture slides with an optional badge, headline, text and button. Pauses on hover and focus, and does not auto advance for people who asked for less motion. */
export function HeroSlider() {
  const { slides } = useStoreSettings().home.sections;
  const { lang, s } = useStoreText();
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const [active, setActive] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const count = slides.length;

  React.useEffect(() => {
    if (count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % count), SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  const go = (to: number) => setActive((to + count) % count);
  return (
    <section
      aria-roledescription="carousel"
      aria-label={s.shell.heroSlides}
      className="page-container pt-5 sm:pt-7"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative overflow-hidden rounded-3xl bg-slate-100">
        <div className="relative aspect-[4/3] sm:aspect-[16/7]">
          {slides.map((slide, index) => {
            const title = localText(slide.title, lang);
            const subtitle = localText(slide.subtitle, lang);
            const badge = localText(slide.badge, lang);
            const cta = localText(slide.ctaLabel, lang);
            const shown = index === active;
            return (
              <div
                key={index}
                role="group"
                aria-roledescription="slide"
                aria-label={fill(s.shell.heroSlide, { number: (index + 1).toLocaleString(locale) })}
                aria-hidden={!shown}
                className={`absolute inset-0 transition-opacity duration-500 ${shown ? "opacity-100" : "pointer-events-none opacity-0"}`}
              >
                <SafeImage
                  src={resolveMediaUrl(slide.image) ?? slide.image}
                  alt={localText(slide.alt, lang)}
                  width={1280}
                  height={560}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  loading={index === 0 ? "eager" : "lazy"}
                  tileClassName="bg-emerald-900 text-emerald-700"
                  iconClassName="size-16"
                  className="size-full object-cover"
                />
                {title || subtitle || badge || cta ? (
                  <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/45 to-black/10 px-5 pb-10 pt-5 sm:items-center sm:bg-gradient-to-r sm:from-black/70 sm:via-black/35 sm:px-20 sm:py-10 lg:px-24">
                    <div className="max-w-xl space-y-3 text-white">
                      {badge ? <span className="inline-block rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-emerald-800">{badge}</span> : null}
                      {title ? <h2 className="text-2xl font-bold leading-[1.35] sm:text-4xl">{title}</h2> : null}
                      {subtitle ? <p className="text-sm leading-relaxed text-white sm:text-base">{subtitle}</p> : null}
                      {cta && slide.ctaHref ? (
                        <NavLink
                          href={slide.ctaHref}
                          tabIndex={shown ? 0 : -1}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
                        >
                          {cta}
                          <IconArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                        </NavLink>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {count > 1 ? (
          <>
            <button
              type="button"
              aria-label={s.shell.prevSlide}
              onClick={() => go(active - 1)}
              className="absolute start-2 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-xs hover:bg-white sm:inline-flex"
            >
              <IconChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={s.shell.nextSlide}
              onClick={() => go(active + 1)}
              className="absolute end-2 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-xs hover:bg-white sm:inline-flex"
            >
              <IconChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1" role="group" aria-label={s.shell.heroSlides}>
              {slides.map((_slide, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={fill(s.shell.heroSlide, { number: (index + 1).toLocaleString(locale) })}
                  aria-current={index === active}
                  onClick={() => setActive(index)}
                  className="grid size-6 place-items-center"
                >
                  <span className={`h-2 rounded-full transition-all ${index === active ? "w-6 bg-white" : "w-2 bg-white/60"}`} />
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
