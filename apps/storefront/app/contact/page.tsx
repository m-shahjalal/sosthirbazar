import type { Metadata } from "next";
import Link from "next/link";
import { fetchStorefrontSettings } from "@/lib/storefront-api";
import { getServerText } from "@/lib/server-lang";
import { fill, localDigits } from "@/lib/text-utils";
import {
  IconArrowLeft,
  IconBrandFacebook,
  IconBrandWhatsapp,
  IconClock,
  IconMail,
  IconMapPin,
  IconPhone,
} from "@tabler/icons-react";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [{ s }, settings] = await Promise.all([getServerText(), fetchStorefrontSettings()]);
  return { title: fill(s.contactPage.metaTitle, { name: settings.storeName }), description: fill(s.contactPage.metaDescription, { name: settings.storeName }) };
}

export default async function ContactPage() {
  const [settings, { s, lang }] = await Promise.all([fetchStorefrontSettings(), getServerText()]);
  const c = s.contactPage;
  const { info } = settings.home;
  const phone = info.hotline || settings.hotline;
  const facebook = info.social.find((item) => item.platform === "facebook")?.url;
  const waDigits = info.whatsapp.replace(/\D/g, "");
  const whatsapp = waDigits ? `https://wa.me/${waDigits.startsWith("0") ? `88${waDigits}` : waDigits}` : "";
  const address = info.address || settings.home.info.address;
  const mapLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  const mapEmbed = `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;
  const stories = [
    { title: s.shell.aboutTitle, body: info.about },
    { title: s.shell.missionTitle, body: info.mission },
    { title: s.shell.visionTitle, body: info.vision },
  ].filter((story) => story.body);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-emerald-700"
      >
        <IconArrowLeft className="h-4 w-4 rtl:rotate-180" />
        {c.back}
      </Link>

      <h1 className="mb-2 text-2xl font-bold text-slate-900">{c.title}</h1>
      <p className="mb-10 text-sm text-slate-500">
        {c.intro}
      </p>

      <div className="grid gap-5 sm:grid-cols-2">
        {/* Phone */}
        {phone ? (
        <a
          href={`tel:${phone.replace(/[^\d+]/g, "")}`}
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
            <IconPhone className="h-5 w-5 text-emerald-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {c.phone}
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {localDigits(phone, lang)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {c.phoneHours}
            </p>
          </div>
        </a>
        ) : null}

        {/* WhatsApp */}
        {whatsapp ? (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-green-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50">
            <IconBrandWhatsapp className="h-5 w-5 text-green-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {c.whatsapp}
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {c.whatsappAction}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {c.whatsappHint}
            </p>
          </div>
        </a>
        ) : null}

        {/* Facebook */}
        {facebook ? (
        <a
          href={facebook}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50">
            <IconBrandFacebook className="h-5 w-5 text-blue-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {c.facebook}
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {settings.storeName}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {c.facebookHint}
            </p>
          </div>
        </a>
        ) : null}

        {/* Email */}
        {info.email ? (
        <a
          href={`mailto:${info.email}`}
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
            <IconMail className="h-5 w-5 text-emerald-700" />
          </span>
          <div className="min-w-0">
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{c.email}</p>
            <p className="break-all text-sm font-semibold text-slate-900">{info.email}</p>
            <p className="mt-1 text-xs text-slate-500">{c.emailHint}</p>
          </div>
        </a>
        ) : null}

        {/* Location */}
        <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
            <IconMapPin className="h-5 w-5 text-emerald-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {c.address}
            </p>
            <p className="text-sm font-semibold text-slate-900">{address || c.addressDefault}</p>
            <p className="mt-1 text-xs text-slate-500">
              {c.addressHint}
            </p>
          </div>
        </div>
      </div>

      {address ? (
        <section aria-labelledby="contact-map" className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
            <h2 id="contact-map" className="text-base font-bold text-slate-900">
              {c.map}
            </h2>
            <a href={mapLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700 hover:underline">
              {c.openMap}
            </a>
          </div>
          <iframe title={c.mapTitle} src={mapEmbed} width="800" height="320" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-72 w-full border-0 sm:h-80" />
        </section>
      ) : null}

      {stories.length > 0 ? (
        <div className="mt-8 grid gap-5">
          {stories.map((story) => (
            <section key={story.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">{story.title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{story.body}</p>
            </section>
          ))}
        </div>
      ) : null}

      {/* Business hours */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <IconClock className="h-4 w-4 text-slate-500" />
          {c.hours}
        </div>
        <div className="space-y-1.5 text-sm text-slate-600">
          <div className="flex justify-between">
            <span>{c.satThu}</span>
            <span className="font-medium">{c.satThuTime}</span>
          </div>
          <div className="flex justify-between">
            <span>{c.fri}</span>
            <span className="font-medium">{c.friTime}</span>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 text-xs text-slate-500">
        <Link href="/policies/delivery" className="hover:text-emerald-700 hover:underline">
          {s.pages.deliveryPolicy}
        </Link>
        <span aria-hidden="true">|</span>
        <Link href="/policies/return" className="hover:text-emerald-700 hover:underline">
          {s.pages.returnPolicy}
        </Link>
      </div>
    </main>
  );
}
