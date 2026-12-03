import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "./context-menu";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { Menubar, MenubarContent, MenubarItem, MenubarMenu, MenubarTrigger } from "./menubar";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "./navigation-menu";

afterEach(() => {
  cleanup();
});

function Example({
  onSelect,
  onChecked,
  onRadio,
}: {
  onSelect?: () => void;
  onChecked?: (checked: boolean) => void;
  onRadio?: (value: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel>My account</DropdownMenuLabel>
          <DropdownMenuItem onClick={onSelect}>
            Profile
            <DropdownMenuShortcut>P</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem disabled>Billing</DropdownMenuItem>
          <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={false} onCheckedChange={onChecked}>
          Show panel
        </DropdownMenuCheckboxItem>
        <DropdownMenuRadioGroup value="one" onValueChange={onRadio}>
          <DropdownMenuRadioItem value="one">One</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="two">Two</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem>Export</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

describe("DropdownMenu", () => {
  it("opens a menu from the trigger with its items", async () => {
    const { user } = renderUi(<Example />);
    const trigger = screen.getByRole("button", { name: "Actions" });

    await user.click(trigger);

    expect(await screen.findByRole("menu")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Profile/ })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Billing" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("opens with the keyboard, moves with arrows, activates with Enter and closes", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(<Example onSelect={onSelect} />);

    screen.getByRole("button", { name: "Actions" }).focus();
    await user.keyboard("{ArrowDown}");
    await screen.findByRole("menu");
    await user.keyboard("{Enter}");

    expect(onSelect).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("closes with Escape", async () => {
    const { user } = renderUi(<Example />);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("does not run a disabled item", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem disabled onClick={onSelect}>
            Billing
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Billing" }));

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("reports a checkbox change", async () => {
    const onChecked = vi.fn();
    const { user } = renderUi(<Example onChecked={onChecked} />);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Show panel" }));

    expect(onChecked.mock.calls[0]?.[0]).toBe(true);
  });

  it("reports a radio change", async () => {
    const onRadio = vi.fn();
    const { user } = renderUi(<Example onRadio={onRadio} />);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const one = await screen.findByRole("menuitemradio", { name: "One" });

    expect(one.getAttribute("aria-checked")).toBe("true");
    await user.click(screen.getByRole("menuitemradio", { name: "Two" }));
    expect(onRadio.mock.calls[0]?.[0]).toBe("two");
  });

  it("opens a submenu with ArrowRight", async () => {
    const { user } = renderUi(<Example />);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const sub = await screen.findByRole("menuitem", { name: "More" });
    sub.focus();
    await user.keyboard("{ArrowRight}");

    expect(await screen.findByRole("menuitem", { name: "Export" })).toBeTruthy();
  });
});

describe("ContextMenu", () => {
  it("opens on the context menu event and runs an item", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(
      <ContextMenu>
        <ContextMenuTrigger>Right click here</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onClick={onSelect}>Copy</ContextMenuItem>
          <ContextMenuCheckboxItem checked>Pinned</ContextMenuCheckboxItem>
        </ContextMenuContent>
      </ContextMenu>,
    );

    fireEvent.contextMenu(screen.getByText("Right click here"));
    await user.click(await screen.findByRole("menuitem", { name: "Copy" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("closes with Escape", async () => {
    const { user } = renderUi(
      <ContextMenu>
        <ContextMenuTrigger>Right click here</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Copy</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );

    fireEvent.contextMenu(screen.getByText("Right click here"));
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });
});

describe("Menubar", () => {
  it("is a menubar whose menus open from their triggers", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(
      <Menubar>
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <MenubarItem onClick={onSelect}>New</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent>
            <MenubarItem>Undo</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>,
    );

    expect(screen.getByRole("menubar")).toBeTruthy();
    await user.click(screen.getByRole("menuitem", { name: "File" }));
    await user.click(await screen.findByRole("menuitem", { name: "New" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe("NavigationMenu", () => {
  it("renders a navigation landmark with a link and a trigger", async () => {
    const { user } = renderUi(
      <NavigationMenu>
        <NavigationMenuList>
          <NavigationMenuItem>
            <NavigationMenuTrigger>Products</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink href="/a">Analytics</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink href="/docs">Docs</NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>,
    );

    expect(screen.getByRole("navigation")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Docs" }).getAttribute("href")).toBe("/docs");

    const trigger = screen.getByRole("button", { name: "Products" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);

    expect(await screen.findByRole("link", { name: "Analytics" })).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("context menu from the keyboard", () => {
  it.each([["{Shift>}{F10}{/Shift}"], ["{ContextMenu}"]])("opens with %s", async (keys) => {
    const { user } = renderUi(
      <ContextMenu>
        <ContextMenuTrigger>Area</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Copy</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );
    await user.tab();
    expect(document.activeElement?.textContent).toBe("Area");
    await user.keyboard(keys);
    expect(await screen.findByRole("menuitem", { name: "Copy" })).toBeTruthy();
  });
});
