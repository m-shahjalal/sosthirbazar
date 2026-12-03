import { useTranslations } from "@sosthirbazar/i18n";
import { Skeleton } from "../elements/skeleton";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../elements/table";
import { cn } from "../lib/cn";

export const dataTableRowHeight = "h-12";

/** One placeholder cell per column slot; a narrow one for the checkbox column. */
export function DataTableSkeletonRows({
  columnIds,
  rowCount,
}: {
  columnIds: readonly string[];
  rowCount: number;
}) {
  const rows = Array.from({ length: rowCount }, (_, index) => index);
  return (
    <>
      {rows.map((row) => (
        <TableRow key={row} data-slot="data-table-skeleton-row" className={dataTableRowHeight}>
          {columnIds.map((id) => (
            <TableCell key={id}>
              <Skeleton className={cn("h-4", id === "select" ? "size-4" : "w-full max-w-40")} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export interface DataTableSkeletonProps {
  columnCount: number;
  rowCount?: number;
  className?: string;
}

/** Stand-in for a whole table before its columns are known. */
export function DataTableSkeleton({
  columnCount,
  rowCount = 10,
  className,
}: DataTableSkeletonProps) {
  const t = useTranslations("table");
  const columnIds = Array.from({ length: columnCount }, (_, index) => `column-${index}`);
  return (
    <div
      data-slot="data-table-skeleton"
      aria-busy="true"
      className={cn("w-full overflow-x-auto rounded-md border", className)}
    >
      <table className="w-full text-sm">
        <caption className="sr-only">{t("loading")}</caption>
        <TableHeader>
          <TableRow className={dataTableRowHeight}>
            {columnIds.map((id) => (
              <TableHead key={id}>
                <Skeleton className="h-4 w-20" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <DataTableSkeletonRows columnIds={columnIds} rowCount={rowCount} />
        </TableBody>
      </table>
    </div>
  );
}
