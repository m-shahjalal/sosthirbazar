import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

afterEach(() => {
  cleanup();
});

function PopoverExample({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger>Dimensions</PopoverTrigger>
      <PopoverContent>
        <PopoverHeader>
          <PopoverTitle>Size</PopoverTitle>
          <PopoverDescription>Set the size.</PopoverDescription>
        </PopoverHeader>
        <button type="button">Inside</button>
      </PopoverContent>
    </Popover>
  );
}

describe("Popover", () => {
  it("opens from the trigger and shows its title and description", async () => {
    const { user } = renderUi(<PopoverExample />);
    const trigger = screen.getByRole("button", { name: "Dimensions" });

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);

    expect(await screen.findByText("Size")).toBeTruthy();
    expect(screen.getByText("Set the size.")).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("opens with the keyboard and closes with Escape", async () => {
    const onOpenChange = vi.fn();
    const { user } = renderUi(<PopoverExample onOpenChange={onOpenChange} />);

    screen.getByRole("button", { name: "Dimensions" }).focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Size");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByText("Size")).toBeNull());
    expect(onOpenChange.mock.calls.map((call) => call[0])).toEqual([true, false]);
  });
});

describe("Tooltip", () => {
  it("shows on keyboard focus and hides on Escape", async () => {
    const { user } = renderUi(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>Help</TooltipTrigger>
          <TooltipContent>More about this</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Help" }));
    expect(await screen.findByText("More about this")).toBeTruthy();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("More about this")).toBeNull());
  });
});

describe("HoverCard", () => {
  it("opens when the trigger is hovered", async () => {
    const { user } = renderUi(
      <HoverCard>
        <HoverCardTrigger delay={0} render={<a href="/user">@ada</a>} />
        <HoverCardContent>Ada Lovelace, mathematician</HoverCardContent>
      </HoverCard>,
    );

    await user.hover(screen.getByRole("link", { name: "@ada" }));

    expect(await screen.findByText("Ada Lovelace, mathematician")).toBeTruthy();
  });
});

const fruits = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
  { value: "cherry", label: "Cherry" },
];

function SelectExample({ onValueChange }: { onValueChange?: (value: unknown) => void }) {
  return (
    <Select defaultValue="apple" items={fruits} onValueChange={onValueChange}>
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Fruits</SelectLabel>
          <SelectItem value="apple">Apple</SelectItem>
          <SelectItem value="banana">Banana</SelectItem>
          <SelectSeparator />
          <SelectItem value="cherry" disabled>
            Cherry
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

describe("Select", () => {
  it("shows the selected value on a named combobox", () => {
    renderUi(<SelectExample />);
    const trigger = screen.getByRole("combobox", { name: "Fruit" });

    expect(trigger.textContent).toContain("Apple");
  });

  it("opens a listbox and picks an option by click", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<SelectExample onValueChange={onValueChange} />);

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await screen.findByRole("listbox");
    await user.click(screen.getByRole("option", { name: "Banana" }));

    expect(onValueChange.mock.calls[0]?.[0]).toBe("banana");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("Banana"),
    );
  });

  it("opens with the keyboard and closes with Escape", async () => {
    const { user } = renderUi(<SelectExample />);

    screen.getByRole("combobox", { name: "Fruit" }).focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  });

  it("marks a disabled option as disabled", async () => {
    const { user } = renderUi(<SelectExample />);

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await screen.findByRole("listbox");

    expect(screen.getByRole("option", { name: "Cherry" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
  });

  it("does not open when disabled", async () => {
    const { user } = renderUi(
      <Select>
        <SelectTrigger aria-label="Fruit" disabled>
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    );

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));

    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
