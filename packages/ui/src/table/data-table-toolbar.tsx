import { useFormatter, useTranslations } from "@sosthirbazar/i18n";
import type { RowData } from "@tanstack/react-table";
import { ListFilterIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "../elements/badge";
import { Button } from "../elements/button";
import { Input } from "../elements/input";
import { Popover, PopoverContent, PopoverTrigger } from "../elements/popover";
import { RadioGroup } from "../elements/radio-group";
import { cn } from "../lib/cn";
import { CheckboxRow, RadioRow } from "./option-row";
import type { DataTableApi } from "./use-data-table";
import { useDebouncedCallback } from "./use-debounced-callback";

export interface FacetOption {
  value: string;
  label: string;
  /** Number of rows with this value; shown next to the option when set. */
  count?: number;
}

export interface FacetFilter<F extends string> {
  id: F;
  label: string;
  options: readonly FacetOption[];
  /** Several values at once (checkboxes) instead of one (radio buttons). */
  multiple?: boolean;
}

export interface DataTableToolbarProps<TRow extends RowData, S extends string, F extends string> {
  api: DataTableApi<TRow, S, F>;
  /** Filter id that holds the search text. Without it there is no search box. */
  searchId?: F;
  searchLabel?: string;
  searchPlaceholder?: string;
  debounceMs?: number;
  filters?: readonly FacetFilter<F>[];
  /** Extra controls placed after the filters, for example view options or export. */
  children?: React.ReactNode;
  className?: string;
}

function withFilter<F extends string>(
  current: Partial<Record<F, string[]>>,
  id: F,
  values: string[],
): Partial<Record<F, string[]>> {
  const next = { ...current };
  if (values.length === 0) delete next[id];
  else next[id] = values;
  return next;
}

export function DataTableToolbar<TRow extends RowData, S extends string, F extends string>({
  api,
  searchId,
  searchLabel,
  searchPlaceholder,
  debounceMs = 300,
  filters = [],
  children,
  className,
}: DataTableToolbarProps<TRow, S, F>) {
  const t = useTranslations("table");
  const { query } = api;
  const external = searchId === undefined ? "" : (query.filters[searchId]?.[0] ?? "");
  const [text, setText] = useState(external);
  const emitted = useRef(external);

  // Follow the query when it changes from outside (reset, saved view), not for our own echoes.
  useEffect(() => {
    if (external !== emitted.current) {
      emitted.current = external;
      setText(external);
    }
  }, [external]);

  const debounced = useDebouncedCallback((value: string) => {
    if (searchId === undefined) return;
    emitted.current = value.trim() === "" ? "" : value;
    api.setFilters(withFilter(api.query.filters, searchId, value.trim() === "" ? [] : [value]));
  }, debounceMs);

  const active =
    text !== "" ||
    Object.values(query.filters).some((values) => Array.isArray(values) && values.length > 0);

  function reset() {
    debounced.cancel();
    emitted.current = "";
    setText("");
    api.setFilters({});
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: <search> is not known to every supported browser and test DOM yet.
    <div
      role="search"
      data-slot="data-table-toolbar"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      {searchId === undefined ? null : (
        <Input
          type="search"
          value={text}
          aria-label={searchLabel ?? t("toolbar.search")}
          placeholder={searchPlaceholder ?? t("toolbar.search")}
          onChange={(event) => {
            setText(event.target.value);
            debounced.call(event.target.value);
          }}
          className="w-full min-w-0 sm:w-64"
        />
      )}
      {filters.map((filter) => (
        <DataTableFacetedFilter
          key={filter.id}
          filter={filter}
          selected={query.filters[filter.id] ?? []}
          onChange={(values) => api.setFilters(withFilter(query.filters, filter.id, values))}
        />
      ))}
      {active ? (
        <Button variant="ghost" onClick={reset}>
          <XIcon aria-hidden="true" data-icon="inline-start" />
          {t("toolbar.reset")}
        </Button>
      ) : null}
      {children}
    </div>
  );
}

export interface DataTableFacetedFilterProps {
  filter: Pick<FacetFilter<string>, "label" | "options" | "multiple">;
  selected: readonly string[];
  onChange: (values: string[]) => void;
}

export function DataTableFacetedFilter({
  filter,
  selected,
  onChange,
}: DataTableFacetedFilterProps) {
  const t = useTranslations("table");
  const format = useFormatter();
  const labels = filter.options.filter((option) => selected.includes(option.value));

  function toggle(value: string, on: boolean) {
    onChange(on ? [...selected, value] : selected.filter((item) => item !== value));
  }

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" />}
        aria-label={t("toolbar.filterBy", { title: filter.label })}
      >
        <ListFilterIcon aria-hidden="true" data-icon="inline-start" />
        {filter.label}
        {selected.length > 0 ? (
          <Badge
            variant="secondary"
            aria-label={t("toolbar.selectedCount", { count: selected.length })}
          >
            {labels.length === 1 && labels[0] ? labels[0].label : format.number(selected.length)}
          </Badge>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-2 p-2">
        {filter.options.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">{t("toolbar.noOptions")}</p>
        ) : filter.multiple ? (
          <ul className="flex flex-col">
            {filter.options.map((option) => (
              <li key={option.value}>
                <CheckboxRow
                  label={option.label}
                  {...countProp(option.count)}
                  checked={selected.includes(option.value)}
                  onCheckedChange={(on) => toggle(option.value, on)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <RadioGroup
            value={selected[0] ?? ""}
            onValueChange={(value) =>
              onChange(typeof value === "string" && value !== "" ? [value] : [])
            }
            aria-label={filter.label}
            className="gap-0"
          >
            {filter.options.map((option) => (
              <RadioRow
                key={option.value}
                value={option.value}
                label={option.label}
                {...countProp(option.count)}
              />
            ))}
          </RadioGroup>
        )}
        {selected.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={() => onChange([])}>
            {t("toolbar.clearFilter")}
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** With exactOptionalPropertyTypes an absent count must be left out, not passed as undefined. */
function countProp(count: number | undefined): { count?: number } {
  return count === undefined ? {} : { count };
}
