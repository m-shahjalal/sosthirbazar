import type { ListQuery } from "@sosthirbazar/contracts/list-query";
import { useTranslations } from "@sosthirbazar/i18n";
import { BookmarkIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../elements/button";
import { Input } from "../elements/input";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "../elements/popover";
import type { SavedView, SavedViewAdapter } from "./saved-views";

export interface DataTableSavedViewsProps<S extends string, F extends string> {
  adapter: SavedViewAdapter<ListQuery<S, F>>;
  query: ListQuery<S, F>;
  /** Called with the stored query when a view is applied. */
  onQueryChange: (next: ListQuery<S, F>) => void;
}

type LoadState = "idle" | "loading" | "ready" | "error";

/** Lists, applies, saves and deletes named queries through a `SavedViewAdapter`. */
export function DataTableSavedViews<S extends string, F extends string>({
  adapter,
  query,
  onQueryChange,
}: DataTableSavedViewsProps<S, F>) {
  const t = useTranslations("table");
  const nameId = useId();
  const [state, setState] = useState<LoadState>("idle");
  const [views, setViews] = useState<SavedView<ListQuery<S, F>>[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setState("loading");
    try {
      setViews(await adapter.list());
      setState("ready");
    } catch {
      setState("error");
    }
  }

  async function save() {
    const trimmed = name.trim();
    if (trimmed === "") return;
    try {
      const view = await adapter.save({ name: trimmed, query });
      setViews((current) => [...current, view]);
      setName("");
      setMessage(t("savedViews.saved"));
    } catch {
      setMessage(t("savedViews.failed"));
    }
  }

  async function remove(id: string) {
    try {
      await adapter.remove(id);
      setViews((current) => current.filter((view) => view.id !== id));
      setMessage(t("savedViews.removed"));
    } catch {
      setMessage(t("savedViews.failed"));
    }
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) {
          setMessage("");
          void load();
        }
      }}
    >
      <PopoverTrigger render={<Button variant="outline" />}>
        <BookmarkIcon aria-hidden="true" data-icon="inline-start" />
        {t("savedViews.label")}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>{t("savedViews.title")}</PopoverTitle>
        </PopoverHeader>
        <div role="status" aria-live="polite" className="text-sm text-muted-foreground">
          {state === "loading" ? t("savedViews.loading") : message}
        </div>
        {state === "error" ? (
          <p role="alert" className="text-sm text-destructive">
            {t("savedViews.failed")}
          </p>
        ) : null}
        {state === "ready" && views.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("savedViews.empty")}</p>
        ) : null}
        {views.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {views.map((view) => (
              <li key={view.id} className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className="min-w-0 flex-1 justify-start"
                  aria-label={t("savedViews.apply", { name: view.name })}
                  onClick={() => onQueryChange(view.query)}
                >
                  <span className="truncate">{view.name}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("savedViews.remove", { name: view.name })}
                  onClick={() => void remove(view.id)}
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label htmlFor={nameId} className="text-sm font-medium">
            {t("savedViews.nameLabel")}
          </label>
          <Input
            id={nameId}
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" disabled={name.trim() === ""}>
            {t("savedViews.save")}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
