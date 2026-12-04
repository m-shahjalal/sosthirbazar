"use client";

import * as React from "react";
import {
  IconArrowRight,
  IconDiscount2,
  IconLeaf,
  IconShieldCheck,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { resolveMediaUrl } from "@/lib/storefront-api";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { HeroSlider } from "./home-sections";
import { SafeImage } from "./safe-image";

interface HeroBannerProps {
  onShowDeals: () => void;
}

export function HeroBanner({ onShowDeals }: HeroBannerProps) {
  const settings = useStoreSettings();
  // Slides from the admin builder replace the classic hero; with none set the classic hero is unchanged.
  if (settings.home.sections.slides.length > 0) {
    // The slides carry h2 headings (or none), so the page's one h1 is the brand line, read by screen readers and search engines.
    return (
      <>
        <h1 className="sr-only">{settings.heroTitle || settings.storeName}</h1>
        <HeroSlider />
      </>
    );
  }
  return <ClassicHero onShowDeals={onShowDeals} />;
}

function ClassicHero({ onShowDeals }: HeroBannerProps) {
  const settings = useStoreSettings();
  const { lang, s } = useStoreText();
  const images = settings.home.hero.images;
  const [active, setActive] = React.useState(0);
  return (
    <section className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-7">
      <div className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-emerald-50 p-6 shadow-sm sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          {/* Left copy */}
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-emerald-800 shadow-xs">
              <IconLeaf className="h-3.5 w-3.5 text-emerald-600" />
              <span>{settings.heroBadge}</span>
            </div>

            <h1 className="text-3xl font-bold leading-[1.35] text-slate-900 sm:text-4xl lg:text-[42px]">
              {settings.heroTitle ? (
                settings.heroTitle
              ) : (
                <>
                  {s.shell.heroTitleA} <span className="text-emerald-700">{s.shell.heroTitleB}</span>
                </>
              )}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-700 sm:text-base">
              {settings.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={settings.home.hero.heroCtaHref || "#catalog"}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98]"
              >
                <span>{settings.home.hero.heroCtaLabel || s.shell.startShopping}</span>
                <IconArrowRight className="h-4 w-4" />
              </a>

              <button
                type="button"
                onClick={onShowDeals}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-800"
              >
                <IconDiscount2 className="h-4 w-4 text-amber-500" />
                <span>{s.shell.todaysDeals}</span>
              </button>
            </div>
          </div>

          {/* Right visual highlights */}
          {images.length > 0 ? (
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-xs">
                {images.map((image, index) => (
                  <div key={image.url} className={`absolute inset-0 transition-opacity duration-500 ${index === active ? "opacity-100" : "opacity-0"}`}>
                    <SafeImage
                      src={resolveMediaUrl(image.url) ?? image.url}
                      alt={image.alt}
                      width={800}
                      height={600}
                      fetchPriority={index === 0 ? "high" : "auto"}
                      iconClassName="size-16"
                      className="size-full object-cover"
                    />
                  </div>
                ))}
              </div>
              {images.length > 1 ? (
                <div className="mt-3 flex justify-center gap-2" role="group" aria-label={s.shell.heroSlides}>
                  {images.map((image, index) => (
                    <button
                      key={image.url}
                      type="button"
                      aria-label={fill(s.shell.heroSlide, { number: (index + 1).toLocaleString(lang === "bn" ? "bn-BD" : "en-US") })}
                      aria-current={index === active}
                      onClick={() => setActive(index)}
                      className="grid size-6 place-items-center"
                    >
                      <span className={`h-2 rounded-full transition-all ${index === active ? "w-6 bg-emerald-600" : "w-2 bg-slate-300"}`} />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200/70 bg-white/90 p-4 shadow-xs">
              <div className="mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-2xl">
                🥬
              </div>
              <h3 className="text-sm font-bold text-slate-900">{s.shell.freshTitle}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {s.shell.freshText}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/70 bg-white/90 p-4 shadow-xs">
              <div className="mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-emerald-700">
                <IconTruckDelivery className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">{s.shell.fastTitle}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {s.shell.fastText}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/70 bg-white/90 p-4 shadow-xs">
              <div className="mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <IconShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">{s.shell.qualityTitle}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {s.shell.qualityText}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-600 p-4 text-white shadow-sm">
              <div className="mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-xl">
                🎁
              </div>
              <h3 className="text-sm font-bold">{s.shell.saverTitle}</h3>
              <p className="mt-1 text-xs text-emerald-50">
                {settings.freeDeliveryText}
              </p>
            </div>
          </div>
          )}
        </div>
      </div>
    </section>
  );
}
