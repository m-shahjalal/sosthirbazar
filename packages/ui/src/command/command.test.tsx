import { I18nProvider } from "@sosthirbazar/i18n";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OverlayHost } from "../overlays";
import { PermissionProvider } from "../permissions";
import { type AppCommand, CommandButton, CommandProvider, useCommands } from "./index";
import { createCommandStore, searchCommands } from "./registry";

afterEach(cleanup);

const command = (id: string, label: string, more: Partial<AppCommand> = {}): AppCommand => ({
  id,
  label,
  group: "General",
  run: () => {},
  ...more,
});

function Page({ commands }: { commands: readonly AppCommand[] }) {
  useCommands(commands);
  return <CommandButton />;
}

const app = (commands: readonly AppCommand[], shown = true) => (
  <I18nProvider locale="en">
    <PermissionProvider can={(name) => (name === "ok" ? true : undefined)}>
      <CommandProvider>{shown ? <Page commands={commands} /> : <input />}</CommandProvider>
    </PermissionProvider>
    <OverlayHost />
  </I18nProvider>
);

describe("registry", () => {
  it("rejects duplicates and removes only its own commands", () => {
    const store = createCommandStore();
    const remove = store.register([command("a", "A")]);
    store.register([command("b", "B")]);
    expect(() => store.register([command("a", "again")])).toThrow('"a"');
    remove();
    expect(store.get().map(({ id }) => id)).toEqual(["b"]);
  });

  it("matches words, keywords, case and composed Bangla, best first", () => {
    const list = [
      command("1", "Open user list", { keywords: ["people"] }),
      command("2", "User settings"),
      command("3", "\u09AF\u09BC\u09C1\u0995\u09CD\u09A4"),
    ];
    const ids = (text: string) => searchCommands(list, text).map(({ id }) => id);
    expect(ids("USER")).toEqual(["2", "1"]);
    expect(ids("list open")).toEqual(["1"]);
    expect(ids("people")).toEqual(["1"]);
    expect(ids("\u09DF\u09C1")).toEqual(["3"]);
    expect(ids("zzz")).toEqual([]);
    expect(ids(" ")).toHaveLength(3);
  });
});

describe("palette", () => {
  it.each(["{Control>}k{/Control}", "{Meta>}k{/Meta}"])("opens with %s and runs", async (keys) => {
    const run = vi.fn();
    render(app([command("a", "Alpha"), command("b", "Beta", { run })]));
    await userEvent.keyboard(keys);
    const input = await screen.findByRole("combobox");
    await waitFor(() => expect(document.activeElement).toBe(input));
    await userEvent.keyboard("bet");
    expect((await screen.findByRole("status")).textContent).toContain("1");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("leaves out denied commands and commands of a page that is gone", async () => {
    const list = [
      command("a", "Allowed", { permission: "ok" }),
      command("d", "Denied", { permission: "no" }),
    ];
    const { rerender } = render(app(list));
    await userEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("option", { name: "Allowed" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Denied" })).toBeNull();
    rerender(app(list, false));
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("does not run while an input method is composing", async () => {
    const run = vi.fn();
    render(app([command("a", "Alpha", { run })]));
    await userEvent.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("combobox");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(run).not.toHaveBeenCalled();
  });

  it("shows a message when a command fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(app([command("a", "Alpha", { run: () => Promise.reject(new Error("private")) })]));
    await userEvent.click(screen.getByRole("button"));
    await userEvent.click(await screen.findByRole("option", { name: "Alpha" }));
    await waitFor(() =>
      expect(document.querySelector('[data-toast="error"]')?.textContent).toBeTruthy(),
    );
    expect(document.body.textContent).not.toContain("private");
    log.mockRestore();
  });
});
