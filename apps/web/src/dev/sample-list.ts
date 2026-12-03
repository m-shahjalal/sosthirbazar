import type { ListQuery } from "@sosthirbazar/contracts/list-query";

// Development only: a fake data source that sorts, filters and pages like a real one would.
export const statuses = ["active", "draft", "archived"] as const;

export interface SampleRow {
  id: string;
  name: string;
  status: (typeof statuses)[number];
  amount: number;
}

export const sampleRows: readonly SampleRow[] = Array.from({ length: 95 }, (_, i) => ({
  id: `item-${i + 1}`,
  // One name looks like a spreadsheet formula, to test that export makes it plain text.
  name: i === 6 ? '=HYPERLINK("x")' : `Item ${String(i + 1).padStart(3, "0")}`,
  status: statuses[i % 3] ?? "active",
  amount: ((i * 37) % 101) * 10,
}));

export type SortId = "name" | "amount";
export type FilterId = "status" | "name";

export function queryRows(query: ListQuery<SortId, FilterId>, rows = sampleRows) {
  const statusFilter = query.filters.status ?? [];
  const text = (query.filters.name?.[0] ?? "").toLowerCase();
  const found = rows.filter(
    (row) =>
      (statusFilter.length === 0 || statusFilter.includes(row.status)) &&
      row.name.toLowerCase().includes(text),
  );
  const sorted = [...found].sort((a, b) => {
    for (const { id, desc } of query.sort) {
      const order = id === "name" ? a.name.localeCompare(b.name) : a.amount - b.amount;
      if (order !== 0) return desc ? -order : order;
    }
    return 0;
  });
  const start = (query.page - 1) * query.pageSize;
  return { rows: sorted.slice(start, start + query.pageSize), total: found.length };
}
