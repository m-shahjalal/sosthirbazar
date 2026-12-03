import { Toast } from "@base-ui/react/toast";
import type { ReactNode } from "react";
import { requireHost } from "./store";

export type ToastKind = "success" | "info" | "warning" | "error" | "loading";

export interface ToastOptions {
  title: ReactNode;
  description?: ReactNode;
  /** A message with an action stays until it is dismissed. */
  action?: { label: ReactNode; onClick: () => void };
}

type Request = ToastOptions & { kind: ToastKind };

export const maxVisible = 3;
export const toastManager = Toast.createToastManager();

// Base UI hides the oldest message at its limit. Here the newest waits instead.
let nextId = 1;
let waiting: { id: string; request: Request }[] = [];
const visible = new Map<string, Request>();

function toBase(id: string, request: Request) {
  const { title, description, kind, action } = request;
  return {
    id,
    title,
    description,
    type: kind,
    priority: kind === "error" ? ("high" as const) : ("low" as const),
    timeout: action || kind === "loading" ? 0 : 5000,
    actionProps: action
      ? {
          children: action.label,
          onClick: () => {
            action.onClick();
            toastManager.close(id);
          },
        }
      : undefined,
    onClose: () => leave(id),
  };
}

function leave(id: string) {
  if (!visible.delete(id)) return;
  const next = waiting.shift();
  if (next) enter(next.id, next.request);
}

function enter(id: string, request: Request) {
  visible.set(id, request);
  toastManager.add(toBase(id, request));
}

function show(kind: ToastKind) {
  return (titleOrOptions: ToastOptions | string): string => {
    requireHost();
    const options = typeof titleOrOptions === "string" ? { title: titleOrOptions } : titleOrOptions;
    const id = `toast-${nextId++}`;
    const request = { ...options, kind };
    if (visible.size < maxVisible) enter(id, request);
    else waiting.push({ id, request });
    return id;
  };
}

export const toast = {
  success: show("success"),
  info: show("info"),
  warning: show("warning"),
  error: show("error"),
  loading: show("loading"),
  /** Changes a message in place, whether it is visible or waiting. */
  update(id: string, change: Partial<Request>) {
    const current = visible.get(id);
    if (current) {
      const request = { ...current, ...change };
      visible.set(id, request);
      toastManager.update(id, toBase(id, request));
      return;
    }
    waiting = waiting.map((entry) =>
      entry.id === id ? { id, request: { ...entry.request, ...change } } : entry,
    );
  },
  dismiss(id: string) {
    waiting = waiting.filter((entry) => entry.id !== id);
    if (visible.has(id)) toastManager.close(id);
  },
  dismissAll() {
    waiting = [];
    for (const id of [...visible.keys()]) toastManager.close(id);
  },
};

export function resetToasts() {
  waiting = [];
  visible.clear();
}
