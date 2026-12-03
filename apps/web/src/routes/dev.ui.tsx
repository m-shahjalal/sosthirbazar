import { createFileRoute, notFound } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

// The condition is constant in a production build, so the showcase is not bundled.
const Showcase = import.meta.env.DEV
  ? lazy(() => import("../dev/showcase").then((module) => ({ default: module.Showcase })))
  : () => null;

export const Route = createFileRoute("/dev/ui")({
  validateSearch: (search: Record<string, unknown>): { section?: string } =>
    typeof search.section === "string" ? { ...search, section: search.section } : { ...search },
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: DevUi,
});

function DevUi() {
  const { section = "" } = Route.useSearch();
  const { locale, theme } = Route.useRouteContext();
  return (
    <Suspense>
      <Showcase section={section} locale={locale} theme={theme} />
    </Suspense>
  );
}
