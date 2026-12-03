import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "./combobox";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./command";

afterEach(() => {
  cleanup();
});

const fruits = ["Apple", "Banana", "Cherry"];

function Example({ onValueChange }: { onValueChange?: (value: string | null) => void }) {
  return (
    <Combobox items={fruits} onValueChange={onValueChange}>
      <ComboboxInput aria-label="Fruit" placeholder="Pick one" showClear />
      <ComboboxContent>
        <ComboboxEmpty>Nothing found</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function Chips() {
  const anchor = useComboboxAnchor();

  return (
    <Combobox items={fruits} multiple defaultValue={["Apple", "Banana"]}>
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(values: string[]) =>
            values.map((value) => <ComboboxChip key={value}>{value}</ComboboxChip>)
          }
        </ComboboxValue>
        <ComboboxChipsInput aria-label="Fruits" />
      </ComboboxChips>
    </Combobox>
  );
}

describe("Combobox", () => {
  it("is a named combobox with a named toggle button", () => {
    renderUi(<Example />);

    expect(screen.getByRole("combobox", { name: "Fruit" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show options" })).toBeTruthy();
  });

  it("filters while typing, picks with the keyboard and reports the value", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Example onValueChange={onValueChange} />);
    const input = screen.getByRole("combobox", { name: "Fruit" });

    await user.click(input);
    await user.keyboard("ban");
    expect(await screen.findByRole("option", { name: "Banana" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Apple" })).toBeNull();

    await user.keyboard("{ArrowDown}{Enter}");

    expect(onValueChange.mock.calls[0]?.[0]).toBe("Banana");
    expect((input as HTMLInputElement).value).toBe("Banana");
  });

  it("shows the empty text when nothing matches", async () => {
    const { user } = renderUi(<Example />);

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await user.keyboard("zzz");

    expect(await screen.findByText("Nothing found")).toBeTruthy();
  });

  it("opens from the toggle button and closes with Escape", async () => {
    const { user } = renderUi(<Example />);

    await user.click(screen.getByRole("button", { name: "Show options" }));
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  });

  it("clears the value with its named clear button", async () => {
    const { user } = renderUi(
      <Combobox items={fruits} defaultValue="Apple">
        <ComboboxInput aria-label="Fruit" showClear />
        <ComboboxContent>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    const input = screen.getByRole("combobox", { name: "Fruit" }) as HTMLInputElement;

    expect(input.value).toBe("Apple");
    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(input.value).toBe("");
  });

  it("does not open or take text when disabled", async () => {
    const { user } = renderUi(
      <Combobox items={fruits} disabled>
        <ComboboxInput aria-label="Fruit" />
        <ComboboxContent>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await user.keyboard("a");

    expect((screen.getByRole("combobox", { name: "Fruit" }) as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("names its buttons in Bangla", () => {
    renderUi(<Example />, "bn");

    expect(screen.getByRole("button", { name: "বিকল্প দেখান" })).toBeTruthy();
  });

  it("removes a chip with its named remove button", async () => {
    const { user } = renderUi(<Chips />);

    const removers = screen.getAllByRole("button", { name: "Remove" });
    expect(removers).toHaveLength(2);
    await user.click(removers[0] as HTMLElement);

    expect(screen.queryByText("Apple")).toBeNull();
    expect(screen.getByText("Banana")).toBeTruthy();
  });
});

function Palette({ onSelect }: { onSelect?: () => void }) {
  return (
    <Command>
      <CommandInput placeholder="Type a command" />
      <CommandList>
        <CommandEmpty>No results</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem {...(onSelect ? { onSelect } : {})}>
            Calendar
            <CommandShortcut>C</CommandShortcut>
          </CommandItem>
          <CommandItem disabled>Search emoji</CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Settings">
          <CommandItem>Profile</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

describe("Command", () => {
  it("has a named search input and a listbox of options", () => {
    renderUi(<Palette />);

    expect(screen.getByRole("combobox", { name: "Search commands" })).toBeTruthy();
    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("filters while typing and shows the empty text", async () => {
    const { user } = renderUi(<Palette />);
    const input = screen.getByRole("combobox", { name: "Search commands" });

    await user.type(input, "prof");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Profile"]);

    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.getByText("No results")).toBeTruthy();
  });

  it("runs the selected item with Enter and ignores a disabled one", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(<Palette onSelect={onSelect} />);

    await user.click(screen.getByRole("combobox", { name: "Search commands" }));
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("option", { name: "Search emoji" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("names its search input in Bangla", () => {
    renderUi(<Palette />, "bn");
    expect(screen.getByRole("combobox", { name: "কমান্ড খুঁজুন" })).toBeTruthy();
  });

  it("opens as a dialog with a default hidden title and no close button", async () => {
    renderUi(
      <CommandDialog open>
        <Command>
          <CommandInput placeholder="Type a command" />
          <CommandList>
            <CommandItem>Calendar</CommandItem>
          </CommandList>
        </Command>
      </CommandDialog>,
    );

    const dialog = await screen.findByRole("dialog", { name: "Command palette" });
    expect(dialog).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("uses the Bangla default title for the dialog", async () => {
    renderUi(
      <CommandDialog open>
        <Command>
          <CommandList>
            <CommandItem>Calendar</CommandItem>
          </CommandList>
        </Command>
      </CommandDialog>,
      "bn",
    );

    expect(await screen.findByRole("dialog", { name: "কমান্ড প্যালেট" })).toBeTruthy();
  });
});
