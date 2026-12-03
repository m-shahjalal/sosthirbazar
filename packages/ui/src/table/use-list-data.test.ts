import type { ListQuery } from "@sosthirbazar/contracts/list-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { type ListPage, useListData } from "./use-list-data";

type Query = ListQuery<"name", "name">;
const query = (page: number): Query => ({ page, pageSize: 10, sort: [], filters: {} });

function controlled() {
  const calls: {
    page: number;
    signal: AbortSignal;
    answer: (p: ListPage<string>) => void;
    fail: () => void;
  }[] = [];
  const fetchPage = vi.fn(
    (q: Query, signal: AbortSignal) =>
      new Promise<ListPage<string>>((resolve, reject) => {
        calls.push({ page: q.page, signal, answer: resolve, fail: () => reject(new Error("x")) });
      }),
  );
  return { calls, fetchPage };
}

describe("useListData", () => {
  it("ignores a late answer for an older query and aborts it", async () => {
    const { calls, fetchPage } = controlled();
    const { result, rerender } = renderHook(({ q }) => useListData(q, fetchPage), {
      initialProps: { q: query(1) },
    });
    expect(result.current.loading).toBe(true);
    rerender({ q: query(2) });
    expect(calls[0]?.signal.aborted).toBe(true);
    await act(async () => calls[1]?.answer({ rows: ["new"], total: 1 }));
    await act(async () => calls[0]?.answer({ rows: ["old"], total: 1 }));
    expect(result.current.rows).toEqual(["new"]);
    expect(result.current.pending).toBe(false);
  });

  it("keeps rows while a newer page loads, and does not refetch an equal query", async () => {
    const { calls, fetchPage } = controlled();
    const { result, rerender } = renderHook(({ q }) => useListData(q, fetchPage), {
      initialProps: { q: query(1) },
    });
    await act(async () => calls[0]?.answer({ rows: ["a"], total: 2 }));
    rerender({ q: query(1) });
    expect(fetchPage).toHaveBeenCalledTimes(1);
    rerender({ q: query(2) });
    expect(result.current).toMatchObject({ rows: ["a"], pending: true, loading: false });
  });

  it("reports an error and retries", async () => {
    const { calls, fetchPage } = controlled();
    const { result } = renderHook(() => useListData(query(1), fetchPage));
    await act(async () => calls[0]?.fail());
    expect(result.current.error).toBe(true);
    act(() => result.current.retry());
    await act(async () => calls[1]?.answer({ rows: ["ok"], total: 1 }));
    await waitFor(() => expect(result.current).toMatchObject({ rows: ["ok"], error: false }));
  });

  it("aborts on unmount", () => {
    const { calls, fetchPage } = controlled();
    const { unmount } = renderHook(() => useListData(query(1), fetchPage));
    unmount();
    expect(calls[0]?.signal.aborted).toBe(true);
  });
});
