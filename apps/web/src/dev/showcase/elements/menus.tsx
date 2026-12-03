import { Button } from "@sosthirbazar/ui/elements/button";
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
} from "@sosthirbazar/ui/elements/command";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@sosthirbazar/ui/elements/context-menu";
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
} from "@sosthirbazar/ui/elements/dropdown-menu";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "@sosthirbazar/ui/elements/menubar";
import { useState } from "react";
import type { Section } from "../types";
import { Block, longText, Page, Row } from "./shared";

function Dropdowns() {
  return (
    <Block title="Dropdown menu">
      <Row>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>Open menu</DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Account</DropdownMenuLabel>
              <DropdownMenuItem>
                Profile
                <DropdownMenuShortcut>Ctrl P</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem disabled>Billing (disabled)</DropdownMenuItem>
              <DropdownMenuItem inset>Inset item</DropdownMenuItem>
              <DropdownMenuItem>{longText}</DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked>Show the toolbar</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem>Show the status bar</DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value="light">
              <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>Sub item</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Row>
    </Block>
  );
}

function Contexts() {
  return (
    <Block title="Context menu" note="Right click the area, or press and hold on a touch screen.">
      <ContextMenu>
        <ContextMenuTrigger className="flex h-24 max-w-md items-center justify-center rounded-lg border border-dashed text-sm">
          Right click here
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          <ContextMenuGroup>
            <ContextMenuLabel>Actions</ContextMenuLabel>
            <ContextMenuItem>
              Back
              <ContextMenuShortcut>Alt Left</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem disabled>Forward (disabled)</ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuCheckboxItem checked>Show bookmarks</ContextMenuCheckboxItem>
          <ContextMenuRadioGroup value="a">
            <ContextMenuRadioItem value="a">Person A</ContextMenuRadioItem>
            <ContextMenuRadioItem value="b">Person B</ContextMenuRadioItem>
          </ContextMenuRadioGroup>
          <ContextMenuSub>
            <ContextMenuSubTrigger>More tools</ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <ContextMenuItem variant="destructive">Clear</ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
        </ContextMenuContent>
      </ContextMenu>
    </Block>
  );
}

function Menubars() {
  return (
    <Block title="Menubar">
      <Menubar aria-label="Application menu" className="max-w-full flex-wrap">
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <MenubarGroup>
              <MenubarLabel>Document</MenubarLabel>
              <MenubarItem>
                New
                <MenubarShortcut>Ctrl N</MenubarShortcut>
              </MenubarItem>
              <MenubarItem disabled>Print (disabled)</MenubarItem>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarSub>
              <MenubarSubTrigger>Share</MenubarSubTrigger>
              <MenubarSubContent>
                <MenubarItem>Email</MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarCheckboxItem checked>Always show the bookmarks</MenubarCheckboxItem>
            <MenubarRadioGroup value="a">
              <MenubarRadioItem value="a">Compact</MenubarRadioItem>
              <MenubarRadioItem value="b">Comfortable</MenubarRadioItem>
            </MenubarRadioGroup>
            <MenubarItem variant="destructive">Reset the view</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
    </Block>
  );
}

function Commands() {
  return (
    <Block title="Command">
      <div className="max-w-md rounded-lg border">
        <Command>
          <CommandInput placeholder="Type a command" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Suggestions">
              <CommandItem>
                Calendar
                <CommandShortcut>Ctrl K</CommandShortcut>
              </CommandItem>
              <CommandItem disabled>Disabled command</CommandItem>
              <CommandItem>{longText}</CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Settings">
              <CommandItem>Profile</CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </div>
      <Row>
        <CommandDialogDemo />
      </Row>
    </Block>
  );
}

function CommandDialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open command dialog
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Type a command" />
          <CommandList>
            <CommandItem>Open</CommandItem>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

function MenusPage() {
  return (
    <Page>
      <Dropdowns />
      <Contexts />
      <Menubars />
      <Commands />
    </Page>
  );
}

export const menus: Section = {
  id: "elements-menus",
  group: "Elements",
  title: "Menus",
  Content: MenusPage,
};
