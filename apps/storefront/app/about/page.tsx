import Link from "next/link";
import type { Metadata } from "next";
import { fetchStorefrontSettings } from "@/lib/storefront-api";
import { getServerText } from "@/lib/server-lang";
import { fill } from "@/lib/text-utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [settings, { s }] = await Promise.all([fetchStorefrontSettings(), getServerText()]);
  return { title: fill(s.pages.aboutTitle, { name: settings.storeName }) };
}

/** The About page: the admin's story, mission and vision (Storefront > Store information). */
export default async function AboutPage() {
  const [settings, { s }] = await Promise.all([fetchStorefrontSettings(), getServerText()]);
  const { info } = settings.home;
  const blocks = [
    { title: fill(s.pages.aboutTitle, { name: settings.storeName }), body: info.about },
    { title: s.pages.mission, body: info.mission },
    { title: s.pages.vision, body: info.vision },
  ].filter((block) => block.body);
  return (
    <main id="main" className="page-container max-w-3xl flex-1 py-10">
      <h1 className="text-h1 font-bold text-slate-900">{fill(s.pages.aboutTitle, { name: settings.storeName })}</h1>
      {blocks.length === 0 ? (
        <p className="mt-4 text-slate-600">{s.pages.aboutEmpty}</p>
      ) : (
        <div className="mt-6 space-y-8">
          {blocks.map((block, index) => (
            <section key={block.title}>
              {index > 0 ? <h2 className="text-h2 font-bold text-slate-900">{block.title}</h2> : null}
              <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-700">{block.body}</p>
            </section>
          ))}
        </div>
      )}
      <Link href="/" className="mt-10 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700 hover:underline">
        {s.pages.goHome}
      </Link>
    </main>
  );
}
