"use client";

import * as React from "react";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useStoreText } from "@/lib/text";

/** Copies the order number; the result is written as text (and announced) so it does not rely on an icon change alone. */
export function CopyOrderNumber({ orderNumber }: { orderNumber: string }) {
  const { s } = useStoreText();
  const [state, setState] = React.useState<"idle" | "copied" | "failed">("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setState("copied");
    } catch {
      setState("failed");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 3000);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
      >
        {state === "copied" ? <IconCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : <IconCopy className="h-4 w-4" aria-hidden="true" />}
        {s.track.copyNumber}
      </button>
      <span role="status" aria-live="polite" className={`text-sm font-medium ${state === "failed" ? "text-danger-700" : "text-emerald-700"}`}>
        {state === "copied" ? s.track.copied : state === "failed" ? s.track.copyFailed : ""}
      </span>
    </span>
  );
}
