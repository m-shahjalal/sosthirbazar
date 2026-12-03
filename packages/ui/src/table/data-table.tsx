import { useTranslations } from "@sosthirbazar/i18n";
import { FlexRender, type RowData } from "@tanstack/react-table";
import { InboxIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react";
import type * as React from "react";
import { Button } from "../elements/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../elements/empty";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../elements/table";
import { cn } from "../lib/cn";
import { DataTableSkeletonRows, dataTableRowHeight } from "./data-table-skeleton";
import type { DataTableApi } from "./use-data-table";

export interface DataTableProps<TRow extends RowData, S extends string, F extends string> {
  api: DataTableApi<TRow, S, F>;
  /** Names the table. Shown as a caption when `showCaption` is set, otherwise read by screen readers only. */
  label: string;
  showCaption?: boolean;
  /** First load: shows placeholder rows with the same column slots. */
  loading?: boolean;
  /** The last request failed: shows a message and, with `onRetry`, a retry button. */
  error?: boolean;
  onRetry?: () => void;
  /** Replaces the default "nothing here yet" content. */
  emptyState?: React.ReactNode;
  /** Number of placeholder rows while loading. Defaults to the page size. */
  skeletonRows?: number;
  className?: string;
  /** Rendered above the table, for example the toolbar. */
  children?: React.ReactNode;
}

function hasActiveFilters(filters: Partial<Record<string, string[]>>): boolean {
  return Object.values(filters).some((values) => values !== undefined && values.length > 0);
}

function ariaSortOf(sorted: false | "asc" | "desc", canSort: boolean) {
  if (sorted === "asc") return "ascending";
  if (sorted === "desc") return "descending";
  return canSort ? "none" : undefined;
}

export function DataTable<TRow extends RowData, S extends string, F extends string>({
  api,
  label,
  showCaption = false,
  loading = false,
  error = false,
  onRetry,
  emptyState,
  skeletonRows,
  className,
  children,
}: DataTableProps<TRow, S, F>) {
  const t = useTranslations("table");
  const { table } = api;
  const rows = table.getRowModel().rows;
  const columns = table.getVisibleLeafColumns();
  const colSpan = Math.max(1, columns.length);
  const busy = loading || api.pending;

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !event.defaultPrevented && api.selectedCount > 0) {
      event.preventDefault();
      api.clearSelection();
    }
  }

  function body() {
    if (loading) {
      return (
        <DataTableSkeletonRows
          columnIds={columns.map((column) => column.id)}
          rowCount={skeletonRows ?? api.query.pageSize}
        />
      );
    }
    if (error) {
      return (
        <TableRow>
          <TableCell colSpan={colSpan} className="whitespace-normal">
            <Empty role="alert" className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TriangleAlertIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t("error.title")}</EmptyTitle>
                <EmptyDescription>{t("error.description")}</EmptyDescription>
              </EmptyHeader>
              {onRetry ? (
                <EmptyContent>
                  <Button variant="outline" onClick={onRetry}>
                    {t("error.retry")}
                  </Button>
                </EmptyContent>
              ) : null}
            </Empty>
          </TableCell>
        </TableRow>
      );
    }
    if (rows.length === 0) {
      const filtered = hasActiveFilters(api.query.filters);
      return (
        <TableRow>
          <TableCell colSpan={colSpan} className="whitespace-normal">
            {filtered ? (
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchXIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>{t("noResults.title")}</EmptyTitle>
                  <EmptyDescription>{t("noResults.description")}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" onClick={() => api.setFilters({})}>
                    {t("noResults.reset")}
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              (emptyState ?? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <InboxIcon aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>{t("empty.title")}</EmptyTitle>
                    <EmptyDescription>{t("empty.description")}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ))
            )}
          </TableCell>
        </TableRow>
      );
    }
    return rows.map((row) => {
      const cells = row.getVisibleCells();
      const rowHeader = cells.find((cell) => cell.column.accessorFn !== undefined) ?? cells[0];
      return (
        <TableRow
          key={row.id}
          data-state={row.getIsSelected() ? "selected" : undefined}
          className={dataTableRowHeight}
        >
          {cells.map((cell) =>
            cell === rowHeader ? (
              <TableHead key={cell.id} scope="row" className="h-auto p-2 font-normal">
                <FlexRender cell={cell} />
              </TableHead>
            ) : (
              <TableCell key={cell.id}>
                <FlexRender cell={cell} />
              </TableCell>
            ),
          )}
        </TableRow>
      );
    });
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape is a shortcut; every control inside stays reachable by keyboard.
    <div
      data-slot="data-table"
      onKeyDown={onKeyDown}
      className={cn("flex w-full min-w-0 flex-col gap-3", className)}
    >
      {children}
      <section
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable so keyboard users can scroll it.
        tabIndex={0}
        aria-label={t("scrollable", { label })}
        className="w-full overflow-x-auto rounded-md border outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <table aria-busy={busy} className="w-full caption-bottom text-sm">
          <caption className={showCaption ? "p-2 text-start font-medium" : "sr-only"}>
            {label}
          </caption>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className={dataTableRowHeight}>
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    aria-sort={ariaSortOf(header.column.getIsSorted(), header.column.getCanSort())}
                    className="h-auto p-2 text-start"
                  >
                    {header.isPlaceholder ? null : <FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>{body()}</TableBody>
        </table>
      </section>
      <div role="status" className="sr-only">
        {loading ? t("loading") : busy || error ? "" : t("rowCount", { count: api.total })}
      </div>
    </div>
  );
}
