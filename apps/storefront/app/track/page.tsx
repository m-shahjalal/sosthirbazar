import type { Metadata } from "next";
import { TrackOrderForm } from "@/components/track-order-form";
import { getServerText } from "@/lib/server-lang";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.track.title, robots: { index: false } };
}

export default async function TrackPage() {
  const { s } = await getServerText();
  return (
    <main className="page-container py-8 sm:py-12">
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">{s.track.title}</h1>
        <p className="mb-6 mt-2 text-sm leading-relaxed text-slate-600">{s.track.intro}</p>
        <TrackOrderForm />
      </div>
    </main>
  );
}
