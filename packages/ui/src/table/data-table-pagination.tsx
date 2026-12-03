import { pageSizes } from "@sosthirbazar/contracts/list-query";
import { useFormatter, useTranslations } from "@sosthirbazar/i18n";
import type { RowData } from "@tanstack/react-table";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "lucide-react";
import { useId } from "react";
import { Button } from "../elements/button";
import { NativeSelect, NativeSelectOption } from "../elements/native-select";
import { cn } from "../lib/cn";
import type { DataTableApi } from "./use-data-table";

export interface DataTablePaginationProps<
  TRow extends RowData,
  S extends string,
  F extends string,
> {
  api: DataTableApi<TRow, S, F>;
  className?: string;
}

export function DataTablePagination<TRow extends RowData, S extends string, F extends string>({
  api,
  className,
}: DataTablePaginationProps<TRow, S, F>) {
  const t = useTranslations("table");
  const format = useFormatter();
  const selectId = useId();
  const { query, pageCount } = api;
  const page = Math.min(query.page, pageCount);
  const first = page <= 1;
  const last = page >= pageCount;

  return (
    <nav
      aria-label={t("pagination.label")}
      className={cn(
        "flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">
        {/* Without a selection column the count of selected rows means nothing. */}
        {api.table.getAllLeafColumns().some((column) => column.id === "select")
          ? t("pagination.selectedOfTotal", { selected: api.selectedCount, total: api.total })
          : t("rowCount", { count: api.total })}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor={selectId} className="text-sm font-medium">
            {t("pagination.rowsPerPage")}
          </label>
          <NativeSelect
            id={selectId}
            size="sm"
            value={String(query.pageSize)}
            onChange={(event) => {
              const next = pageSizes.find((size) => String(size) === event.target.value);
              if (next !== undefined) api.setPageSize(next);
            }}
          >
            {pageSizes.map((size) => (
              <NativeSelectOption key={size} value={String(size)}>
                {format.number(size)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <p className="text-sm font-medium" aria-live="polite">
          {t("pagination.pageOf", { page, pages: pageCount })}
        </p>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("pagination.first")}
            disabled={first}
            onClick={() => api.setPage(1)}
          >
            <ChevronsLeftIcon aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t("pagination.previous")}
            disabled={first}
            onClick={() => api.setPage(page - 1)}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t("pagination.next")}
            disabled={last}
            onClick={() => api.setPage(page + 1)}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t("pagination.last")}
            disabled={last}
            onClick={() => api.setPage(pageCount)}
          >
            <ChevronsRightIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
