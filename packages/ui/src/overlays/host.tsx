import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { cn } from "../lib/cn";
import { OverlayBoundary } from "./boundary";
import { type DismissReason, type Entry, type Guard, overlayStore } from "./store";
import { ToastHost } from "./toast-host";

const sides = {
  top: "inset-x-0 top-0 max-h-[85dvh] border-b",
  right: "inset-y-0 right-0 w-full max-w-md border-l",
  bottom: "inset-x-0 bottom-0 max-h-[85dvh] border-t",
  left: "inset-y-0 left-0 w-full max-w-md border-r",
} as const;

const reasons: Record<string, DismissReason> = {
  "escape-key": "escape",
  "outside-press": "outside",
};

/** Renders open overlays. Place it once, inside the providers they need. */
export function OverlayHost() {
  const entries = useSyncExternalStore(
    overlayStore.subscribe,
    overlayStore.get,
    overlayStore.getServer,
  );
  useEffect(() => overlayStore.mount(), []);
  return (
    <>
      <Layers entries={entries} />
      <ToastHost />
    </>
  );
}

// Layers are nested in React, so Base UI knows which one is on top.
function Layers({ entries }: { entries: readonly Entry[] }) {
  const [entry, ...above] = entries;
  return entry ? <Layer key={entry.id} entry={entry} above={above} /> : null;
}

function Layer({ entry, above }: { entry: Entry; above: readonly Entry[] }) {
  const { id, definition, opener } = entry;
  const Content = definition.component;
  // Stable, so that content may use them in effects.
  const done = useCallback(
    (value: unknown) => overlayStore.settle(id, { status: "done", value }),
    [id],
  );
  const dismiss = useCallback(() => void overlayStore.requestClose(id, "cancel"), [id]);
  const setGuard = useCallback((guard: Guard | null) => overlayStore.setGuard(id, guard), [id]);
  const popup = useRef<HTMLDivElement>(null);
  // An alert dialog does not close on an outside press.
  const Root = definition.kind === "confirm" ? AlertDialog.Root : Dialog.Root;
  return (
    <Root
      open={!entry.closing}
      onOpenChange={(open, details) => {
        if (open) return;
        details.cancel();
        void overlayStore.requestClose(id, reasons[details.reason] ?? "cancel");
      }}
      onOpenChangeComplete={(open) => {
        if (!open) overlayStore.remove(id);
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop forceRender className="fixed inset-0 z-(--ui-layer-overlay) bg-overlay" />
        <Dialog.Popup
          ref={popup}
          data-overlay={definition.kind}
          initialFocus={() =>
            popup.current?.querySelector<HTMLElement>("[data-overlay-safe]") ?? true
          }
          finalFocus={() =>
            opener instanceof HTMLElement && opener.isConnected && opener !== document.body
              ? opener
              : true
          }
          className={cn(
            "fixed z-(--ui-layer-overlay) overflow-y-auto border-border bg-popover p-6 text-popover-foreground shadow-overlay",
            definition.kind === "sheet"
              ? sides[definition.side ?? "right"]
              : "top-1/2 left-1/2 max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border",
          )}
        >
          <OverlayBoundary
            onClose={() => overlayStore.settle(id, { status: "dismissed", reason: "error" })}
          >
            <Content input={entry.input} done={done} dismiss={dismiss} setGuard={setGuard} />
          </OverlayBoundary>
        </Dialog.Popup>
      </Dialog.Portal>
      <Layers entries={above} />
    </Root>
  );
}
