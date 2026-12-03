import {
  type ColumnDef,
  columnVisibilityFeature,
  metaHelper,
  type ReactTable,
  type RowData,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/react-table";

export interface DataTableColumnMeta {
  /** Plain-text name of the column, used by the view options, sort list and CSV headers. */
  label?: string;
}

export const dataTableFeatures = tableFeatures({
  columnVisibilityFeature,
  rowSelectionFeature,
  rowSortingFeature,
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

export type DataTableFeatures = typeof dataTableFeatures;

export type DataTableColumnDef<TRow extends RowData> = ColumnDef<DataTableFeatures, TRow>;

export type DataTableInstance<TRow extends RowData> = ReactTable<DataTableFeatures, TRow>;
