"use client";

import { useRouter } from "next/navigation";
import { IconLanguage } from "@tabler/icons-react";
import { LANGUAGE_SWITCH_ENABLED } from "@/lib/locale";
import { setLang, useStoreText } from "@/lib/text";

/** Renders nothing while the English shop is off (lib/locale.ts). Icon-only, like the other header controls. One click switches to the other language (the label names it) and re-renders the server parts. */
export function LanguageSwitch({ className = "", tone = "dark", showLabel = false }: { className?: string; tone?: "dark" | "light"; showLabel?: boolean }) {
  const router = useRouter();
  const { lang, s } = useStoreText();
  if (!LANGUAGE_SWITCH_ENABLED) return null;
  const next = lang === "bn" ? "en" : "bn";
  const target = next === "en" ? s.nav.switchToEn : s.nav.switchToBn;
  return (
    <button
      type="button"
      onClick={() => {
        setLang(next);
        router.refresh();
      }}
      aria-label={`${s.nav.language}: ${target}`}
      title={target}
      lang={next}
      className={`${showLabel ? "inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold" : "grid size-11 place-items-center rounded-full sm:size-9"} transition-colors ${tone === "light" ? "text-white/90 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"} ${className}`}
    >
      <IconLanguage size={18} aria-hidden="true" />
      {showLabel ? <span>{target}</span> : null}
    </button>
  );
}
