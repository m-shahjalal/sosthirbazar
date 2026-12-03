import type { ComponentType } from "react";
import { currentOpener } from "./opener";

export type DismissReason = "cancel" | "escape" | "outside" | "navigation" | "error" | "unmounted";

export type Outcome<Result> =
  | { status: "done"; value: Result }
  | { status: "dismissed"; reason: DismissReason };

/** Returns whether the overlay may close. */
export type Guard = () => boolean | Promise<boolean>;

export interface OverlayProps<Input, Result> {
  input: Input;
  done: (value: Result) => void;
  dismiss: () => void;
  setGuard: (guard: Guard | null) => void;
}

export interface OverlayDefinition<Input, Result> {
  kind: "dialog" | "confirm" | "sheet";
  side?: "top" | "right" | "bottom" | "left";
  component: ComponentType<OverlayProps<Input, Result>>;
}

export interface Entry {
  id: number;
  definition: OverlayDefinition<unknown, unknown>;
  input: unknown;
  opener: Element | null;
  closing: boolean;
  guard: Guard | null;
  asking: boolean;
  settle: (outcome: Outcome<unknown>) => void;
}

export function defineOverlay<Input, Result>(
  definition: OverlayDefinition<Input, Result>,
): OverlayDefinition<Input, Result> {
  return definition;
}

const none: readonly Entry[] = [];
let entries = none;
let nextId = 1;
let mounted = false;
const listeners = new Set<() => void>();

function publish(next: readonly Entry[]) {
  entries = next;
  for (const listener of listeners) listener();
}

const find = (id: number) => entries.find((entry) => entry.id === id);

/** Settles this overlay and everything above it. Later calls do nothing. */
function settle(id: number, outcome: Outcome<unknown>) {
  const index = entries.findIndex((entry) => entry.id === id);
  if (index === -1 || entries[index]?.closing) return;
  const affected = entries.slice(index);
  publish(entries.map((entry, i) => (i >= index ? { ...entry, closing: true } : entry)));
  for (const entry of affected.reverse()) {
    if (entry.closing) continue;
    entry.settle(entry.id === id ? outcome : { status: "dismissed", reason: "unmounted" });
  }
}

async function mayClose(id: number): Promise<boolean> {
  const entry = find(id);
  if (!entry || entry.closing || entry.asking) return false;
  if (!entry.guard) return true;
  update(id, { asking: true });
  try {
    return await entry.guard();
  } finally {
    update(id, { asking: false });
  }
}

function update(id: number, change: Partial<Entry>) {
  if (find(id)) publish(entries.map((e) => (e.id === id ? { ...e, ...change } : e)));
}

async function requestClose(id: number, reason: DismissReason) {
  if (await mayClose(id)) settle(id, { status: "dismissed", reason });
}

// Throwing keeps requests on the server from sharing state between visitors.
export function requireHost() {
  if (!mounted) throw new Error("Overlays need a mounted <OverlayHost> in the browser.");
}

/** Opens an overlay and resolves once, when it is finished or dismissed. */
export function open<Input, Result>(
  definition: OverlayDefinition<Input, Result>,
  input: Input,
): Promise<Outcome<Result>> {
  requireHost();
  return new Promise((resolve) => {
    const entry: Entry = {
      id: nextId++,
      // Input and result are paired by this function's own types.
      definition: definition as OverlayDefinition<unknown, unknown>,
      input,
      opener: currentOpener(),
      closing: false,
      guard: null,
      asking: false,
      settle: resolve as (outcome: Outcome<unknown>) => void,
    };
    publish([...entries, entry]);
  });
}

/** Asks every open overlay, top first, whether it may close. */
export async function canLeave(): Promise<boolean> {
  for (const entry of [...entries].reverse()) {
    if (!entry.closing && !(await mayClose(entry.id))) return false;
  }
  return true;
}

/** Closes everything without asking guards. */
export function closeAll(reason: DismissReason = "navigation") {
  for (const entry of [...entries].reverse()) settle(entry.id, { status: "dismissed", reason });
}

export const overlayStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get: () => entries,
  getServer: () => none,
  settle,
  requestClose,
  setGuard: (id: number, guard: Guard | null) => update(id, { guard }),
  /** Called when the closing animation has finished. */
  remove(id: number) {
    const index = entries.findIndex((entry) => entry.id === id);
    if (index !== -1 && entries[index]?.closing) publish(entries.slice(0, index));
  },
  mount() {
    if (mounted) throw new Error("Only one <OverlayHost> may be mounted.");
    mounted = true;
    return () => {
      closeAll("unmounted");
      publish(none);
      mounted = false;
    };
  },
};
