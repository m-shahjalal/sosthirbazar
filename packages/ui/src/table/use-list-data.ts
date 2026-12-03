import type { ListQuery } from "@sosthirbazar/contracts/list-query";
import { useCallback, useEffect, useRef, useState } from "react";

export interface ListPage<TRow> {
  rows: TRow[];
  total: number;
}

export interface ListDataState<TRow> {
  rows: TRow[];
  total: number;
  /** True before the first answer arrives. */
  loading: boolean;
  /** True while a newer query is being fetched; the previous rows stay visible. */
  pending: boolean;
  error: boolean;
  retry: () => void;
}

/**
 * Fetches a list page for a query. A newer query aborts the older request, and an answer that
 * arrives late for an older query is ignored, so it never replaces newer rows.
 * Use it when data is not loaded by the router.
 */
export function useListData<TRow, S extends string, F extends string>(
  query: ListQuery<S, F>,
  fetchPage: (query: ListQuery<S, F>, signal: AbortSignal) => Promise<ListPage<TRow>>,
): ListDataState<TRow> {
  const [page, setPage] = useState<ListPage<TRow> | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fetcher = useRef(fetchPage);
  fetcher.current = fetchPage;
  const key = JSON.stringify(query);

  useEffect(() => {
    void attempt;
    const controller = new AbortController();
    setPending(true);
    setError(false);
    fetcher.current(JSON.parse(key) as ListQuery<S, F>, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setPage(result);
        setPending(false);
      },
      () => {
        if (controller.signal.aborted) return;
        setError(true);
        setPending(false);
      },
    );
    return () => controller.abort();
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return {
    rows: page?.rows ?? [],
    total: page?.total ?? 0,
    loading: page === null && pending,
    pending,
    error,
    retry,
  };
}
