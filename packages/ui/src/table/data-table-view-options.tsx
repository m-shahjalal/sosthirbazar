import { useTranslations } from "@sosthirbazar/i18n";
import type { RowData } from "@tanstack/react-table";
import { Columns3Icon } from "lucide-react";
import { Button } from "../elements/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "../elements/popover";
import type { DataTableInstance } from "./features";
import { CheckboxRow } from "./option-row";

export interface DataTableViewOptionsProps<TRow extends RowData> {
  table: DataTableInstance<TRow>;
}

/** Shows or hides columns. Columns that cannot be hidden (select, actions) are not listed. */
export function DataTableViewOptions<TRow extends RowData>({
  table,
}: DataTableViewOptionsProps<TRow>) {
  const t = useTranslations("table");
  const columns = table.getAllLeafColumns().filter((column) => column.getCanHide());

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        <Columns3Icon aria-hidden="true" data-icon="inline-start" />
        {t("viewOptions.label")}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 gap-2 p-2">
        <PopoverHeader>
          <PopoverTitle>{t("viewOptions.title")}</PopoverTitle>
          <PopoverDescription>{t("viewOptions.description")}</PopoverDescription>
        </PopoverHeader>
        <ul className="flex flex-col">
          {columns.map((column) => (
            <li key={column.id}>
              <CheckboxRow
                label={column.columnDef.meta?.label ?? column.id}
                checked={column.getIsVisible()}
                onCheckedChange={(on) => column.toggleVisibility(on)}
              />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
