import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { listSearch } from "../dev/sample-list-search";

// The condition is constant in a production build, so the sample is not bundled.
const SampleTable = import.meta.env.DEV
  ? lazy(() => import("../dev/sample-table").then((module) => ({ default: module.SampleTable })))
  : () => null;

// Development only: simulates a data source that fails or has no records at all.
const sources = ["fail", "empty"] as const;
type Source = (typeof sources)[number];

export const Route = createFileRoute("/dev/table")({
  validateSearch: (input: Record<string, unknown>) => {
    const source = sources.find((name) => name === input.source);
    return { ...listSearch.validateSearch(input), ...(source ? { source } : {}) } as ReturnType<
      typeof listSearch.validateSearch
    > & { source?: Source };
  },
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search);
    const { queryRows } = await import("../dev/sample-list");
    // A delay shows the loading state, as a real data source would.
    await new Promise((resolve) => setTimeout(resolve, 150));
    let result: { rows: ReturnType<typeof queryRows>["rows"]; total: number; failed?: boolean };
    try {
      if (deps.search.source === "fail") throw new Error("private data source detail");
      result = queryRows(query, deps.search.source === "empty" ? [] : undefined);
    } catch {
      // The table shows its own error state with a retry; the detail is not kept or shown.
      return { rows: [], total: 0, failed: true };
    }
    const last = listSearch.redirectSearch(query, result.total);
    if (last)
      throw redirect({
        to: "/dev/table",
        search: { ...last, ...(deps.search.source ? { source: deps.search.source } : {}) },
        replace: true,
      });
    return { ...result, failed: false };
  },
  component: () => (
    <Suspense>
      <SampleTable />
    </Suspense>
  ),
});
