import { useTranslations } from "@sosthirbazar/i18n";
import type { RowData } from "@tanstack/react-table";
import { ArrowDownUpIcon, XIcon } from "lucide-react";
import { useId } from "react";
import { Badge } from "../elements/badge";
import { Button } from "../elements/button";
import { NativeSelect, NativeSelectOption } from "../elements/native-select";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "../elements/popover";
import { type DataTableApi, maxSortColumns, toSortEntry } from "./use-data-table";

export interface DataTableSortListProps<TRow extends RowData, S extends string, F extends string> {
  api: DataTableApi<TRow, S, F>;
}

/** Edits the whole sort order (up to three columns) without needing the Shift key. */
export function DataTableSortList<TRow extends RowData, S extends string, F extends string>({
  api,
}: DataTableSortListProps<TRow, S, F>) {
  const t = useTranslations("table");
  const selectId = useId();
  const sort = api.query.sort;
  const labelOf = (id: string) => api.table.getColumn(id)?.columnDef.meta?.label ?? id;
  const available = api.table
    .getAllLeafColumns()
    .filter((column) => column.getCanSort() && !sort.some((entry) => entry.id === column.id));
  const full = sort.length >= maxSortColumns;

  function addColumn(id: string) {
    const match = api.table.getColumn(id);
    if (!match) return;
    api.setSort([...sort, ...toSortEntry<S>(match.id, false)]);
  }

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        <ArrowDownUpIcon aria-hidden="true" data-icon="inline-start" />
        {t("sortList.label")}
        {sort.length > 0 ? <Badge variant="secondary">{sort.length}</Badge> : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>{t("sortList.title")}</PopoverTitle>
        </PopoverHeader>
        {sort.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("sortList.empty")}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {sort.map((entry) => (
              <li key={entry.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">{labelOf(entry.id)}</span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={t("sortList.toggleDirection", { column: labelOf(entry.id) })}
                  onClick={() =>
                    api.setSort(
                      sort.map((item) =>
                        item.id === entry.id ? { id: item.id, desc: !item.desc } : item,
                      ),
                    )
                  }
                >
                  {entry.desc ? t("sortList.descending") : t("sortList.ascending")}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("sortList.remove", { column: labelOf(entry.id) })}
                  onClick={() => api.setSort(sort.filter((item) => item.id !== entry.id))}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ol>
        )}
        {full ? (
          <p className="text-sm text-muted-foreground">
            {t("sortList.limit", { max: maxSortColumns })}
          </p>
        ) : available.length > 0 ? (
          <NativeSelect
            id={selectId}
            aria-label={t("sortList.addColumn")}
            className="w-full"
            value=""
            onChange={(event) => addColumn(event.target.value)}
          >
            <NativeSelectOption value="">{t("sortList.addColumn")}</NativeSelectOption>
            {available.map((column) => (
              <NativeSelectOption key={column.id} value={column.id}>
                {labelOf(column.id)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : null}
        {sort.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={() => api.setSort([])}>
            {t("sortList.reset")}
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
