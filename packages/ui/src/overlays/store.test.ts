import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canLeave, closeAll, defineOverlay, open, overlayStore } from "./store";

const plain = defineOverlay<null, string>({ kind: "dialog", component: () => null });
let unmount: () => void;

beforeEach(() => {
  unmount = overlayStore.mount();
});
afterEach(() => {
  unmount();
});

function top() {
  const entry = overlayStore.get().at(-1);
  if (!entry) throw new Error("no overlay is open");
  return entry.id;
}

describe("overlay store", () => {
  it("throws without a host, and for a second host", () => {
    expect(() => overlayStore.mount()).toThrow("Only one");
    unmount();
    expect(() => open(plain, null)).toThrow("mounted");
    unmount = overlayStore.mount();
  });

  it("keeps the first outcome only", async () => {
    const result = open(plain, null);
    const id = top();
    overlayStore.settle(id, { status: "done", value: "a" });
    overlayStore.settle(id, { status: "done", value: "b" });
    closeAll();
    expect(await result).toEqual({ status: "done", value: "a" });
  });

  it("gives two identical requests their own outcomes", async () => {
    const first = open(plain, null);
    const firstId = top();
    const second = open(plain, null);
    overlayStore.settle(top(), { status: "done", value: "second" });
    overlayStore.settle(firstId, { status: "done", value: "first" });
    expect([await first, await second].map((o) => o.status === "done" && o.value)).toEqual([
      "first",
      "second",
    ]);
  });

  it("settles the layers above a finished layer", async () => {
    const lower = open(plain, null);
    const id = top();
    const upper = open(plain, null);
    overlayStore.settle(id, { status: "done", value: "x" });
    expect(await upper).toEqual({ status: "dismissed", reason: "unmounted" });
    expect(await lower).toEqual({ status: "done", value: "x" });
  });

  it.each(["cancel", "escape", "outside", "error"] as const)("reports %s", async (reason) => {
    const result = open(plain, null);
    await overlayStore.requestClose(top(), reason);
    expect(await result).toEqual({ status: "dismissed", reason });
  });

  it("reports navigation and unmounting", async () => {
    const left = open(plain, null);
    closeAll();
    expect(await left).toEqual({ status: "dismissed", reason: "navigation" });
    const gone = open(plain, null);
    unmount();
    unmount = overlayStore.mount();
    expect(await gone).toEqual({ status: "dismissed", reason: "unmounted" });
    expect(overlayStore.get()).toEqual([]);
  });

  it("asks a guard once at a time and allows a later attempt", async () => {
    const result = open(plain, null);
    const id = top();
    const answers: ((answer: boolean) => void)[] = [];
    const guard = vi.fn(() => new Promise<boolean>((resolve) => answers.push(resolve)));
    overlayStore.setGuard(id, guard);
    const attempt = overlayStore.requestClose(id, "escape");
    await overlayStore.requestClose(id, "escape");
    expect(guard).toHaveBeenCalledTimes(1);
    answers[0]?.(false);
    await attempt;
    expect(overlayStore.get()).toHaveLength(1);
    const again = overlayStore.requestClose(id, "outside");
    answers[1]?.(true);
    await again;
    expect(await result).toEqual({ status: "dismissed", reason: "outside" });
  });

  it("stays open when a guard fails", async () => {
    void open(plain, null);
    overlayStore.setGuard(top(), () => Promise.reject(new Error("guard")));
    await expect(overlayStore.requestClose(top(), "escape")).rejects.toThrow("guard");
    expect(overlayStore.get()[0]).toMatchObject({ closing: false, asking: false });
  });

  it("asks guards from the top down before leaving", async () => {
    const order: string[] = [];
    void open(plain, null);
    overlayStore.setGuard(top(), () => order.push("lower") > 0);
    void open(plain, null);
    overlayStore.setGuard(top(), () => order.push("upper") > 0);
    expect(await canLeave()).toBe(true);
    expect(order).toEqual(["upper", "lower"]);
    overlayStore.setGuard(top(), () => false);
    expect(await canLeave()).toBe(false);
    expect(overlayStore.get()).toHaveLength(2);
  });

  it("removes a layer only after it started closing", () => {
    void open(plain, null);
    overlayStore.remove(top());
    expect(overlayStore.get()).toHaveLength(1);
    const id = top();
    closeAll();
    overlayStore.remove(id);
    expect(overlayStore.get()).toEqual([]);
  });
});
