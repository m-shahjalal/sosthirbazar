import { useTranslations } from "@sosthirbazar/i18n";
import type { RowData } from "@tanstack/react-table";
import { Loader2Icon, XIcon } from "lucide-react";
import type * as React from "react";
import { useState } from "react";
import { Button } from "../elements/button";
import { cn } from "../lib/cn";
import type { DataTableApi } from "./use-data-table";

export interface BulkAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  variant?: "default" | "outline" | "secondary" | "destructive";
  /** Receives the ids of every selected row, including rows on other pages. */
  onAction: (ids: string[]) => void | Promise<void>;
  /** Clear the selection once the action finished without error. */
  clearOnSuccess?: boolean;
}

export interface DataTableActionBarProps<TRow extends RowData, S extends string, F extends string> {
  api: DataTableApi<TRow, S, F>;
  actions: readonly BulkAction[];
  className?: string;
}

/**
 * Bar of bulk actions for the selected rows. The selected count is always announced politely;
 * Escape clears the selection.
 */
export function DataTableActionBar<TRow extends RowData, S extends string, F extends string>({
  api,
  actions,
  className,
}: DataTableActionBarProps<TRow, S, F>) {
  const t = useTranslations("table");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const count = api.selectedCount;

  async function run(action: BulkAction) {
    setFailed(false);
    setBusyId(action.id);
    try {
      await action.onAction(api.selectedIds);
      if (action.clearOnSuccess) api.clearSelection();
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {failed ? t("actionBar.failed") : count > 0 ? t("actionBar.selected", { count }) : ""}
      </div>
      {count > 0 ? (
        <section
          aria-label={t("actionBar.region")}
          aria-busy={busyId !== null}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
              event.preventDefault();
              api.clearSelection();
            }
          }}
          className={cn(
            "flex flex-wrap items-center gap-2 rounded-lg border bg-popover p-2 text-popover-foreground shadow-md",
            className,
          )}
        >
          {failed ? (
            <span className="px-2 text-sm text-destructive">{t("actionBar.failed")}</span>
          ) : null}
          <span aria-hidden="true" className="px-2 text-sm font-medium">
            {t("actionBar.selected", { count })}
          </span>
          {actions.map((action) => (
            <Button
              key={action.id}
              variant={action.variant ?? "outline"}
              disabled={busyId !== null}
              aria-busy={busyId === action.id}
              onClick={() => void run(action)}
            >
              {busyId === action.id ? (
                <Loader2Icon aria-hidden="true" className="animate-spin" data-icon="inline-start" />
              ) : (
                action.icon
              )}
              {action.label}
              {busyId === action.id ? (
                <span className="sr-only">{t("actionBar.working")}</span>
              ) : null}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="icon"
            className="ms-auto"
            aria-label={t("actionBar.clear")}
            disabled={busyId !== null}
            onClick={() => api.clearSelection()}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </section>
      ) : null}
    </>
  );
}
