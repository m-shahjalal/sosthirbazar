import Link from "next/link";
import { IconArrowLeft, IconMoodSad } from "@tabler/icons-react";
import { getServerText } from "@/lib/server-lang";

export default async function NotFound() {
  const { lang, s } = await getServerText();
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-6 inline-flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
        <IconMoodSad className="h-10 w-10 text-slate-400" />
      </div>

      <h1 className="mb-2 text-5xl font-bold text-slate-800">{(404).toLocaleString(lang === "bn" ? "bn-BD" : "en-US", { useGrouping: false })}</h1>
      <h2 className="mb-3 text-xl font-semibold text-slate-700">{s.shell.notFoundTitle}</h2>
      <p className="mb-8 max-w-sm text-sm leading-relaxed text-slate-500">{s.shell.notFoundText}</p>

      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98]"
      >
        <IconArrowLeft className="h-4 w-4" />
        <span>{s.shell.notFoundHome}</span>
      </Link>
    </div>
  );
}
