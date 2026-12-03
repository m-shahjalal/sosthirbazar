import { I18nProvider, type Locale } from "@sosthirbazar/i18n";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirm, defineOverlay, OverlayHost, OverlayParts, open, toast } from "./index";

function Host({ locale = "en" }: { locale?: Locale }) {
  return (
    <I18nProvider locale={locale}>
      <OverlayHost />
    </I18nProvider>
  );
}

afterEach(() => {
  act(() => toast.dismissAll());
  cleanup();
});

function start(options: Parameters<typeof confirm>[0]) {
  let result: Promise<boolean> = Promise.resolve(false);
  act(() => {
    result = confirm(options);
  });
  return result;
}

describe("confirm", () => {
  it("starts on the safe choice and returns true only when confirmed", async () => {
    render(<Host />);
    const first = start({ title: "Delete?" });
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" })),
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await first).toBe(true);
    for (const close of [
      () => userEvent.click(screen.getByRole("button", { name: "Cancel" })),
      () => userEvent.keyboard("{Escape}"),
    ]) {
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      const result = start({ title: "Delete?" });
      await screen.findByRole("alertdialog", { name: "Delete?" });
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" })),
      );
      await close();
      expect(await result).toBe(false);
    }
  });

  it("runs once, shows a failure and can be retried", async () => {
    render(<Host />);
    let fail: (error: Error) => void = () => {};
    const action = vi
      .fn<(signal: AbortSignal) => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            fail = reject;
          }),
      )
      .mockResolvedValueOnce();
    const result = start({ title: "Delete?", action });
    const button = await screen.findByRole("button", { name: "Confirm" });
    await userEvent.dblClick(button);
    expect(action).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    act(() => fail(new Error("secret detail")));
    expect((await screen.findByRole("alert")).textContent).not.toContain("secret");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await result).toBe(true);
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("needs the required text", async () => {
    render(<Host />);
    const result = start({ title: "Delete?", requireText: "DELETE" });
    const button = await screen.findByRole("button", { name: "Confirm" });
    expect(button.hasAttribute("disabled")).toBe(true);
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(button);
    expect(await result).toBe(true);
  });

  it("changes language while open and keeps typed text", async () => {
    const { rerender } = render(<Host />);
    void start({ title: "Delete?", requireText: "DELETE" });
    await userEvent.type(await screen.findByRole("textbox"), "DEL");
    rerender(<Host locale="bn" />);
    expect(screen.getByRole("button", { name: "বাতিল" })).toBeTruthy();
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("DEL");
  });

  it("aborts the action when the host goes away", async () => {
    const { unmount } = render(<Host />);
    let signal: AbortSignal | undefined;
    const result = start({
      title: "Delete?",
      action: (given) => {
        signal = given;
        return new Promise(() => {});
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    unmount();
    expect(await result).toBe(false);
    expect(signal?.aborted).toBe(true);
    render(<Host />);
  });
});

describe("broken content", () => {
  it("shows an error with a close button", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = defineOverlay<null, string>({
      kind: "dialog",
      component: () => {
        throw new Error("broken");
      },
    });
    render(<Host />);
    let result: ReturnType<typeof open<null, string>> | undefined;
    act(() => {
      result = open(broken, null);
    });
    await userEvent.click(await screen.findByRole("button", { name: "Close" }));
    expect(await result).toEqual({ status: "dismissed", reason: "error" });
    log.mockRestore();
  });
});

describe("toast", () => {
  const shown = () =>
    [...document.querySelectorAll("[data-toast]:not([data-ending-style])")].map(
      (node) => node.textContent,
    );

  it("shows three and keeps the newest waiting", async () => {
    render(<Host />);
    const ids: string[] = [];
    act(() => {
      for (const n of [1, 2, 3, 4, 5]) ids.push(toast.info({ title: `m${n}` }));
    });
    await waitFor(() => expect(shown()).toHaveLength(3));
    expect(shown().join()).not.toMatch(/m4|m5/);
    act(() => toast.update(ids[3] ?? "", { title: "changed" }));
    act(() => toast.dismiss(ids[0] ?? ""));
    await waitFor(() => expect(shown().join()).toContain("changed"));
    expect(shown().join()).not.toContain("m5");
  });

  it("keeps a message with an action and updates in place", async () => {
    vi.useFakeTimers();
    try {
      render(<Host />);
      let id = "";
      const onClick = vi.fn();
      act(() => {
        id = toast.loading("work");
        toast.warning({ title: "undo?", action: { label: "Undo", onClick } });
        toast.info("gone soon");
      });
      await act(() => vi.advanceTimersByTimeAsync(7000));
      expect(shown().join()).toMatch(/work/);
      expect(shown().join()).toMatch(/undo\?/);
      expect(shown().join()).not.toMatch(/gone soon/);
      act(() => toast.update(id, { kind: "success", title: "finished" }));
      expect(shown().join()).toMatch(/finished/);
      await act(() => vi.advanceTimersByTimeAsync(7000));
      expect(shown().join()).not.toMatch(/finished/);
      act(() => screen.getByRole("button", { name: "Undo", hidden: true }).click());
      expect(onClick).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(shown().join()).not.toMatch(/undo\?/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("throws without a host", () => {
    expect(() => toast.info("x")).toThrow("mounted");
    expect(() =>
      open(defineOverlay({ kind: "dialog", component: () => <OverlayParts.Title /> }), null),
    ).toThrow();
  });
});
