import { Button } from "@sosthirbazar/ui/elements/button";
import { useAppForm } from "@sosthirbazar/ui/form";
import {
  confirm,
  defineOverlay,
  OverlayParts,
  type OverlayProps,
  open,
  toast,
} from "@sosthirbazar/ui/overlays";
import { Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import type { Section } from "./types";

function Layer({ input, done, dismiss, setGuard }: OverlayProps<{ depth: number }, string>) {
  return (
    <div className="grid gap-4">
      <OverlayParts.Title className="font-semibold text-lg">Layer {input.depth}</OverlayParts.Title>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void open(dialog, { depth: input.depth + 1 })}>
          Deeper {input.depth}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            done("a");
            done("b");
          }}
        >
          Done {input.depth}
        </Button>
        <Button variant="outline" onClick={dismiss}>
          Dismiss {input.depth}
        </Button>
        <Button variant="outline" onClick={() => setGuard(() => false)}>
          Guard {input.depth}
        </Button>
        <Link to="/" className="underline">
          Leave {input.depth}
        </Link>
      </div>
    </div>
  );
}
const dialog = defineOverlay<{ depth: number }, string>({ kind: "dialog", component: Layer });
const sheets = (["right", "left", "top", "bottom"] as const).map((side) => ({
  side,
  overlay: defineOverlay<{ depth: number }, string>({ kind: "sheet", side, component: Layer }),
}));

const edit = defineOverlay<{ name: string }, string>({
  kind: "sheet",
  component: ({ input, done, dismiss, setGuard }) => {
    const form = useAppForm({
      defaultValues: { name: input.name },
      onSubmit: ({ value }) => done(value.name),
    });
    const onDirty = useCallback(
      (dirty: boolean) =>
        setGuard(dirty ? () => confirm({ title: "Discard changes?", destructive: true }) : null),
      [setGuard],
    );
    return (
      <form.AppForm>
        <form.Root>
          <OverlayParts.Title className="font-semibold text-lg">Edit name</OverlayParts.Title>
          <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
          <form.DirtyObserver onChange={onDirty} />
          <div className="flex gap-2">
            <form.SubmitButton />
            <Button variant="outline" onClick={dismiss}>
              Close editor
            </Button>
          </div>
        </form.Root>
      </form.AppForm>
    );
  },
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Overlays() {
  const [log, setLog] = useState<string[]>([]);
  const add = (text: string) => setLog((old) => [...old, text]);
  const start = async (overlay: typeof dialog) => {
    const outcome = await open(overlay, { depth: 1 });
    add(outcome.status === "done" ? outcome.value : outcome.reason);
  };
  const ask = async (options: Parameters<typeof confirm>[0]) => add(String(await confirm(options)));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void start(dialog)}>Open dialog</Button>
        {sheets.map(({ side, overlay }) => (
          <Button key={side} variant="outline" onClick={() => void start(overlay)}>
            Open {side} sheet
          </Button>
        ))}
        <Button
          variant="outline"
          onClick={async () => {
            const outcome = await open(edit, { name: "Ada" });
            add(outcome.status === "done" ? outcome.value : outcome.reason);
          }}
        >
          Open editor
        </Button>
        <Button variant="outline" onClick={() => void ask({ title: "Continue?" })}>
          Ask
        </Button>
        <Button
          variant="destructive"
          onClick={() =>
            void ask({
              title: "Delete this item?",
              description: "This cannot be undone.",
              destructive: true,
              requireText: "DELETE",
              action: () => wait(600),
            })
          }
        >
          Delete
        </Button>
        <Button
          variant="outline"
          onClick={() => void ask({ title: "Fail?", action: () => Promise.reject(new Error("x")) })}
        >
          Failing action
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            for (const n of [1, 2, 3, 4, 5]) toast.info(`Message ${n}`);
          }}
        >
          Five messages
        </Button>
        <Button
          variant="outline"
          onClick={async () => {
            const id = toast.loading("Saving");
            await wait(500);
            toast.update(id, { kind: "success", title: "Saved" });
          }}
        >
          Progress message
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast.error({ title: "Failed", action: { label: "Undo", onClick: () => add("undo") } })
          }
        >
          Error message
        </Button>
      </div>
      <output aria-label="Results">{log.join(",")}</output>
    </>
  );
}

export const overlaySections: Section[] = [
  { id: "overlays", group: "Overlays", title: "Dialogs, sheets, messages", Content: Overlays },
];
