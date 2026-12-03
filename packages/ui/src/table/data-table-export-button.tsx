import type { ListQuery } from "@sosthirbazar/contracts/list-query";
import { useTranslations } from "@sosthirbazar/i18n";
import { DownloadIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "../elements/button";

export interface DataTableExportButtonProps<S extends string, F extends string> {
  query: ListQuery<S, F>;
  /** When set and not empty, only these rows are exported. */
  selectedIds?: readonly string[];
  /** Fetches the data and saves the file; the table does not know the file format. */
  exporter: (query: ListQuery<S, F>, selectedIds?: readonly string[]) => void | Promise<void>;
  className?: string;
}

export function DataTableExportButton<S extends string, F extends string>({
  query,
  selectedIds,
  exporter,
  className,
}: DataTableExportButtonProps<S, F>) {
  const t = useTranslations("table");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run() {
    setFailed(false);
    setBusy(true);
    try {
      await (selectedIds && selectedIds.length > 0
        ? exporter(query, selectedIds)
        : exporter(query));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        className={className}
        disabled={busy}
        aria-busy={busy}
        onClick={() => void run()}
      >
        {busy ? (
          <Loader2Icon aria-hidden="true" className="animate-spin" data-icon="inline-start" />
        ) : (
          <DownloadIcon aria-hidden="true" data-icon="inline-start" />
        )}
        {busy ? t("export.working") : t("export.label")}
      </Button>
      <span role="status" aria-live="polite" className="text-sm text-destructive">
        {failed ? t("export.failed") : ""}
      </span>
    </>
  );
}
