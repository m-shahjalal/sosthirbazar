import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@sosthirbazar/ui/elements/alert-dialog";
import { Button } from "@sosthirbazar/ui/elements/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@sosthirbazar/ui/elements/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@sosthirbazar/ui/elements/drawer";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@sosthirbazar/ui/elements/hover-card";
import { Input } from "@sosthirbazar/ui/elements/input";
import { Label } from "@sosthirbazar/ui/elements/label";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@sosthirbazar/ui/elements/popover";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@sosthirbazar/ui/elements/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@sosthirbazar/ui/elements/tooltip";
import { useId } from "react";
import type { Section } from "../types";
import { Block, Glyph, longText, Page, Row } from "./shared";

function Dialogs() {
  return (
    <Block
      title="Dialog and alert dialog"
      note="Each opens on a click, so the page stays readable."
    >
      <Row>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>Open dialog</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit profile</DialogTitle>
              <DialogDescription>{longText}</DialogDescription>
            </DialogHeader>
            <DialogFooter showCloseButton>
              <Button>Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>
            Dialog without a close icon
          </DialogTrigger>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>No corner button</DialogTitle>
              <DialogDescription>Close it with the button below.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Done</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {(["default", "sm"] as const).map((size) => (
          <AlertDialog key={size}>
            <AlertDialogTrigger render={<Button variant="destructive" />}>
              Delete, {size}
            </AlertDialogTrigger>
            <AlertDialogContent size={size}>
              <AlertDialogHeader>
                <AlertDialogMedia>
                  <Glyph name="info" />
                </AlertDialogMedia>
                <AlertDialogTitle>Delete the account?</AlertDialogTitle>
                <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive">Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ))}
      </Row>
    </Block>
  );
}

function Sheets() {
  return (
    <Block title="Sheet">
      <Row>
        {(["right", "left", "top", "bottom"] as const).map((side) => (
          <Sheet key={side}>
            <SheetTrigger render={<Button variant="outline" />}>Sheet from the {side}</SheetTrigger>
            <SheetContent side={side}>
              <SheetHeader>
                <SheetTitle>Sheet, {side}</SheetTitle>
                <SheetDescription>{longText}</SheetDescription>
              </SheetHeader>
              <SheetFooter>
                <SheetClose render={<Button variant="outline" />}>Close sheet</SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        ))}
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>
            Sheet without a close icon
          </SheetTrigger>
          <SheetContent showCloseButton={false}>
            <SheetHeader>
              <SheetTitle>No corner button</SheetTitle>
              <SheetDescription>Close it with the button below.</SheetDescription>
            </SheetHeader>
            <SheetFooter>
              <SheetClose render={<Button variant="outline" />}>Done</SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </Row>
    </Block>
  );
}

function Drawers() {
  return (
    <Block title="Drawer">
      <Row>
        {(["down", "up", "left", "right"] as const).map((direction) => (
          <Drawer key={direction} swipeDirection={direction} showSwipeHandle>
            <DrawerTrigger render={<Button variant="outline" />}>Drawer, {direction}</DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Drawer, {direction}</DrawerTitle>
                <DrawerDescription>Swipe it away or use the button.</DrawerDescription>
              </DrawerHeader>
              <DrawerFooter>
                <DrawerClose render={<Button variant="outline" />}>Close drawer</DrawerClose>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
        ))}
      </Row>
    </Block>
  );
}

function Floating() {
  const id = useId();
  return (
    <Block title="Popover, tooltip and hover card">
      <TooltipProvider>
        <Row>
          <Popover>
            <PopoverTrigger render={<Button variant="outline" />}>Open popover</PopoverTrigger>
            <PopoverContent>
              <PopoverHeader>
                <PopoverTitle>Dimensions</PopoverTitle>
                <PopoverDescription>Set the size of the layer.</PopoverDescription>
              </PopoverHeader>
              <Label htmlFor={`${id}-width`}>Width</Label>
              <Input id={`${id}-width`} defaultValue="100%" autoComplete="off" />
            </PopoverContent>
          </Popover>
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <Tooltip key={side}>
              <TooltipTrigger render={<Button variant="outline" />}>Tooltip {side}</TooltipTrigger>
              <TooltipContent side={side}>Tip on the {side}</TooltipContent>
            </Tooltip>
          ))}
          <Tooltip>
            <TooltipTrigger render={<Button size="icon" variant="outline" aria-label="Add item" />}>
              <Glyph name="plus" />
            </TooltipTrigger>
            <TooltipContent>Add item</TooltipContent>
          </Tooltip>
          <HoverCard>
            <HoverCardTrigger render={<a href="#elements-hover" className="underline" />}>
              Hover or focus this link
            </HoverCardTrigger>
            <HoverCardContent>
              <p className="font-medium text-sm">Ada Lovelace</p>
              <p className="text-muted-foreground text-sm">{longText}</p>
            </HoverCardContent>
          </HoverCard>
        </Row>
      </TooltipProvider>
    </Block>
  );
}

function OverlaysPage() {
  return (
    <Page>
      <Dialogs />
      <Sheets />
      <Drawers />
      <Floating />
    </Page>
  );
}

export const overlays: Section = {
  id: "elements-overlays",
  group: "Elements",
  title: "Overlays",
  Content: OverlaysPage,
};
