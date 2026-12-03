import { useTranslations } from "@sosthirbazar/i18n";
import { Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "../lib/cn";

export type GlobalLoaderProps = {
  /** Milliseconds to wait before the loader appears, so quick loads never flash. Default 200. */
  delay?: number;
  /** Overrides the translated "Loading page". */
  label?: string;
};

/** Full-page loader. The status region is always present so the text is announced when it fills. */
export function GlobalLoader({ delay = 200, label }: GlobalLoaderProps) {
  const t = useTranslations("layout");
  const [shown, setShown] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) {
      setShown(true);
      return;
    }
    setShown(false);
    const timer = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  return (
    <div
      data-slot="global-loader"
      role="status"
      className={cn(
        shown
          ? "fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background/80 text-foreground"
          : "sr-only",
      )}
    >
      {shown ? (
        <>
          <Loader2Icon
            aria-hidden="true"
            className="size-8 animate-spin motion-reduce:animate-none"
          />
          <p className="text-sm font-medium">{label ?? t("loadingPage")}</p>
        </>
      ) : null}
    </div>
  );
}

export type TopProgressProps = {
  active: boolean;
  label?: string;
};

/** Thin indeterminate route-change bar pinned to the top of the viewport. */
export function TopProgress({ active, label }: TopProgressProps) {
  const t = useTranslations("layout");
  if (!active) return null;
  return (
    <div
      data-slot="top-progress"
      role="progressbar"
      aria-label={label ?? t("loadingPage")}
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-primary/20"
    >
      <div className="h-full w-2/5 animate-pulse rounded-e-full bg-primary motion-reduce:animate-none" />
    </div>
  );
}
