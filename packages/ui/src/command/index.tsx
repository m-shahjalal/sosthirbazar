import { Autocomplete } from "@base-ui/react/autocomplete";
import { useTranslations } from "@sosthirbazar/i18n";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "../elements/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../elements/dialog";
import { toast } from "../overlays";
import { usePermissions } from "../permissions";
import {
  type AppCommand,
  type CommandStore,
  createCommandStore,
  groupCommands,
  searchCommands,
} from "./registry";

export type { AppCommand } from "./registry";

const CommandContext = createContext<{
  store: CommandStore;
  open: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

function useCommandContext() {
  const context = useContext(CommandContext);
  if (!context) throw new Error("Commands need a <CommandProvider>.");
  return context;
}

/** Place it inside the permission provider. It also renders the palette. */
export function CommandProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createCommandStore);
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ store, open, setOpen }), [store, open]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey) return;
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setOpen(true);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <CommandContext value={value}>
      {children}
      <CommandPalette />
    </CommandContext>
  );
}

/** Registers commands while the calling component is shown. Memoize the list. */
export function useCommands(commands: readonly AppCommand[]) {
  const { store } = useCommandContext();
  useEffect(() => store.register(commands), [store, commands]);
}

export function CommandButton({ children }: { children?: ReactNode }) {
  const { setOpen } = useCommandContext();
  const t = useTranslations("command");
  return (
    <Button
      type="button"
      variant="outline"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={() => setOpen(true)}
    >
      {children ?? t("open")}
    </Button>
  );
}

function CommandPalette() {
  const { open, setOpen } = useCommandContext();
  const t = useTranslations("command");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
        <CommandList onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CommandList({ onDone }: { onDone: () => void }) {
  const { store } = useCommandContext();
  const can = usePermissions();
  const t = useTranslations("command");
  const [search, setSearch] = useState("");
  const all = useSyncExternalStore(store.subscribe, store.get, store.get);
  const allowed = all.filter(({ permission }) => !permission || can(permission));
  const found = searchCommands(allowed, search);
  const groups = groupCommands(found);

  async function run(command: AppCommand) {
    onDone();
    try {
      await command.run();
    } catch (error) {
      console.error(error);
      toast.error(t("failed"));
    }
  }

  return (
    <Autocomplete.Root
      inline
      open
      items={groups}
      mode="none"
      autoHighlight="always"
      value={search}
      itemToStringValue={(command: AppCommand) => command.label}
      onValueChange={(text, details) => {
        // Choosing a command must not replace the search text.
        if (details.reason === "input-change" || details.reason === "input-clear") setSearch(text);
      }}
    >
      <Autocomplete.Input
        aria-label={t("search")}
        placeholder={t("search")}
        className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
        onKeyDown={(event) => {
          // Enter that finishes a word of an input method must not run a command.
          if (event.key === "Enter" && event.nativeEvent.isComposing) {
            event.preventBaseUIHandler();
          }
        }}
      />
      <p role="status" className="text-muted-foreground text-sm">
        {t("results", { count: found.length })}
      </p>
      <Autocomplete.List className="max-h-80 overflow-y-auto">
        {(group: { label: string; items: AppCommand[] }) => (
          <Autocomplete.Group key={group.label} items={group.items} className="py-1">
            <Autocomplete.GroupLabel className="px-2 py-1 text-muted-foreground text-xs">
              {group.label}
            </Autocomplete.GroupLabel>
            <Autocomplete.Collection>
              {(command: AppCommand) => (
                <Autocomplete.Item
                  key={command.id}
                  value={command}
                  className="cursor-default rounded-md px-2 py-1.5 text-sm data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                  onClick={() => void run(command)}
                >
                  {command.label}
                </Autocomplete.Item>
              )}
            </Autocomplete.Collection>
          </Autocomplete.Group>
        )}
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}
