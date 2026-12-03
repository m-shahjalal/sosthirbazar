import { useTranslations } from "@sosthirbazar/i18n";
import type { CellContext, HeaderContext, RowData } from "@tanstack/react-table";
import type * as React from "react";
import { Checkbox } from "../elements/checkbox";
import type { DataTableColumnDef, DataTableFeatures } from "./features";

function SelectHeader<TRow extends RowData>({
  table,
}: Pick<HeaderContext<DataTableFeatures, TRow, unknown>, "table">) {
  const t = useTranslations("table");
  const all = table.getIsAllPageRowsSelected();
  return (
    <Checkbox
      aria-label={t("selectAll")}
      checked={all}
      indeterminate={!all && table.getIsSomePageRowsSelected()}
      onCheckedChange={(value) => table.toggleAllPageRowsSelected(value)}
    />
  );
}

function SelectCell<TRow extends RowData>({
  row,
}: Pick<CellContext<DataTableFeatures, TRow, unknown>, "row">) {
  const t = useTranslations("table");
  return (
    <Checkbox
      aria-label={t("selectRow")}
      checked={row.getIsSelected()}
      disabled={!row.getCanSelect()}
      onCheckedChange={(value) => row.toggleSelected(value)}
    />
  );
}

/** Checkbox column. Selection is kept by row id, so it survives page changes. */
export function getSelectColumn<TRow extends RowData>(): DataTableColumnDef<TRow> {
  return {
    id: "select",
    header: ({ table }) => <SelectHeader table={table} />,
    cell: ({ row }) => <SelectCell row={row} />,
    enableSorting: false,
    enableHiding: false,
  };
}

function ActionsHeader() {
  const t = useTranslations("table");
  return <span className="sr-only">{t("rowActions")}</span>;
}

/** Trailing column that holds per-row actions, for example a menu button. */
export function getActionsColumn<TRow extends RowData>(
  renderActions: (row: TRow) => React.ReactNode,
): DataTableColumnDef<TRow> {
  return {
    id: "actions",
    header: () => <ActionsHeader />,
    cell: ({ row }) => renderActions(row.original),
    enableSorting: false,
    enableHiding: false,
  };
}
