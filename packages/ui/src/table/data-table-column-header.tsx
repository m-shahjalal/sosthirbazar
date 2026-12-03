import { useTranslations } from "@sosthirbazar/i18n";
import type { Column, RowData } from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import type { DataTableFeatures } from "./features";

export interface DataTableColumnHeaderProps<TRow extends RowData>
  extends React.ComponentProps<"div"> {
  column: Column<DataTableFeatures, TRow, unknown>;
  /** Text of the header; defaults to the column's meta label, then its id. */
  label?: string;
}

/** Header text that sorts on click; Shift+click adds the column to a multi-column sort. */
export function DataTableColumnHeader<TRow extends RowData>({
  column,
  label,
  className,
  ...props
}: DataTableColumnHeaderProps<TRow>) {
  const t = useTranslations("table");
  const text = label ?? column.columnDef.meta?.label ?? column.id;

  if (!column.getCanSort()) {
    return (
      <div className={cn("truncate", className)} {...props}>
        {text}
      </div>
    );
  }

  const sorted = column.getIsSorted();
  const Icon =
    sorted === "asc" ? ArrowUpIcon : sorted === "desc" ? ArrowDownIcon : ChevronsUpDownIcon;

  return (
    <div className={cn("flex items-center", className)} {...props}>
      <button
        type="button"
        title={t("columnHeader.shiftHint")}
        onClick={column.getToggleSortingHandler()}
        className="-ms-2 inline-flex h-8 min-w-8 items-center gap-1.5 rounded-md px-2 font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
      >
        <span>{text}</span>
        {sorted ? (
          <span className="sr-only">
            {sorted === "asc"
              ? t("columnHeader.sortedAscending")
              : t("columnHeader.sortedDescending")}
          </span>
        ) : null}
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </div>
  );
}
