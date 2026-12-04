"use client";

import { useSyncExternalStore } from "react";
import { hasThirdPartyTrackers } from "@/lib/tracking/config";
import { shouldAskConsent } from "@/lib/tracking/consent";
import {
  getConsentChoice,
  isConsentPromptOpen,
  setConsent,
  subscribeConsent,
  type ConsentChoice,
  type TrackingConfig,
} from "@/lib/tracking";
import { useStoreText } from "@/lib/text";

/**
 * A small notice that asks once, and again when the visitor opens "Cookie settings". It is only there when the store
 * asks for consent and has a third-party tracker to ask about. `initialChoice` is the cookie as the server saw it, so
 * the first paint already matches and a returning visitor never sees the notice flash.
 */
export function ConsentBanner({ config, initialChoice }: { config: TrackingConfig; initialChoice: ConsentChoice | null }) {
  const { s } = useStoreText();
  const choice = useSyncExternalStore(subscribeConsent, getConsentChoice, () => initialChoice);
  const reopened = useSyncExternalStore(subscribeConsent, isConsentPromptOpen, () => false);
  const ask = config.requireConsent && hasThirdPartyTrackers(config) && (reopened || shouldAskConsent(config, choice, true));
  if (!ask) return null;

  const button = "inline-flex min-h-10 flex-1 items-center justify-center rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700";
  return (
    <section
      aria-label={s.consent.label}
      className="fixed inset-x-3 z-40 rounded-xl border border-slate-200 bg-white p-4 shadow-lg lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-96"
      style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
    >
      <h2 className="text-sm font-bold text-slate-900">{s.consent.title}</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">{s.consent.text}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setConsent("denied")} className={`${button} border border-slate-300 text-slate-700 hover:bg-slate-50`}>
          {s.consent.reject}
        </button>
        <button type="button" onClick={() => setConsent("granted")} className={`${button} bg-emerald-700 text-white hover:bg-emerald-800`}>
          {s.consent.accept}
        </button>
      </div>
    </section>
  );
}
