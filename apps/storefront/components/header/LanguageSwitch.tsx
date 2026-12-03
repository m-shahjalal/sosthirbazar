"use client";

import { useRouter } from "next/navigation";
import { IconLanguage } from "@tabler/icons-react";
import { setLang, useStoreText } from "@/lib/text";

/** Shows the other language; switching writes the shared cookie and re-renders the server parts of the page. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const router = useRouter();
  const { lang, s } = useStoreText();
  const next = lang === "bn" ? "en" : "bn";
  return (
    <button
      type="button"
      onClick={() => {
        setLang(next);
        router.refresh();
      }}
      aria-label={`${s.nav.language}: ${next === "en" ? s.nav.switchToEn : s.nav.switchToBn}`}
      lang={next}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 ${className}`}
    >
      <IconLanguage className="h-5 w-5" aria-hidden="true" />
      <span>{next === "en" ? s.nav.switchToEn : s.nav.switchToBn}</span>
    </button>
  );
}
