import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useTranslations } from "@sosthirbazar/i18n";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "../elements/button";
import { Input } from "../elements/input";
import { Label } from "../elements/label";
import { Spinner } from "../elements/spinner";
import { defineOverlay, type OverlayProps, open } from "./store";

export interface ConfirmOptions {
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  destructive?: boolean;
  /** The person must type this word before confirming. */
  requireText?: string;
  /** Runs while the confirmation stays open. A failure is shown and can be retried. */
  action?: (signal: AbortSignal) => unknown;
}

function ConfirmContent({ input, done, dismiss, setGuard }: OverlayProps<ConfirmOptions, true>) {
  const t = useTranslations("overlay");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState("");
  const running = useRef<AbortController | null>(null);
  const inputId = useId();
  useEffect(() => () => running.current?.abort(), []);

  async function run() {
    if (running.current) return;
    if (!input.action) return done(true);
    const controller = new AbortController();
    running.current = controller;
    setGuard(() => false);
    setBusy(true);
    setFailed(false);
    try {
      await input.action(controller.signal);
      if (!controller.signal.aborted) done(true);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      running.current = null;
      setGuard(null);
      setBusy(false);
    }
  }

  const ready = !input.requireText || typed.trim() === input.requireText;
  return (
    <form
      className="grid gap-4"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void run();
      }}
    >
      <AlertDialog.Title className="font-semibold text-lg">{input.title}</AlertDialog.Title>
      {input.description ? (
        <AlertDialog.Description className="text-muted-foreground text-sm">
          {input.description}
        </AlertDialog.Description>
      ) : null}
      {input.requireText ? (
        <div className="grid gap-2">
          <Label htmlFor={inputId}>{t("typeToConfirm", { text: input.requireText })}</Label>
          <Input
            id={inputId}
            value={typed}
            autoComplete="off"
            disabled={busy}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="text-destructive text-sm">
          {t("actionFailed")}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          data-overlay-safe=""
          disabled={busy}
          onClick={dismiss}
        >
          {input.cancelLabel ?? t("cancel")}
        </Button>
        <Button
          type="submit"
          variant={input.destructive ? "destructive" : "default"}
          disabled={!ready}
          aria-disabled={busy}
        >
          {busy ? <Spinner aria-hidden aria-label={undefined} role="presentation" /> : null}
          {failed ? t("retry") : (input.confirmLabel ?? t("confirm"))}
        </Button>
      </div>
    </form>
  );
}

const confirmOverlay = defineOverlay<ConfirmOptions, true>({
  kind: "confirm",
  component: ConfirmContent,
});

/** Resolves to true only when the person confirmed and the action, if any, succeeded. */
export async function confirm(options: ConfirmOptions): Promise<boolean> {
  const outcome = await open(confirmOverlay, options);
  return outcome.status === "done";
}
