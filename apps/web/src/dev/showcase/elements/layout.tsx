import { AspectRatio } from "@sosthirbazar/ui/elements/aspect-ratio";
import { Button } from "@sosthirbazar/ui/elements/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@sosthirbazar/ui/elements/carousel";
import { DirectionProvider } from "@sosthirbazar/ui/elements/direction";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@sosthirbazar/ui/elements/pagination";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@sosthirbazar/ui/elements/resizable";
import { ScrollArea } from "@sosthirbazar/ui/elements/scroll-area";
import { Separator } from "@sosthirbazar/ui/elements/separator";
import type { Section } from "../types";
import { Block, longText, Page, pictureUrl } from "./shared";

function Ratios() {
  return (
    <Block title="Aspect ratio">
      <div className="grid gap-4 sm:grid-cols-3">
        {([16 / 9, 1, 4 / 3] as const).map((ratio) => (
          <AspectRatio key={ratio} ratio={ratio} className="overflow-hidden rounded-lg bg-muted">
            <img
              src={pictureUrl}
              alt={`Placeholder with the ratio ${ratio.toFixed(2)}`}
              className="size-full object-cover"
            />
          </AspectRatio>
        ))}
      </div>
    </Block>
  );
}

function Separators() {
  return (
    <Block title="Separator">
      <div className="grid max-w-md gap-3 text-sm">
        <span>Above</span>
        <Separator />
        <span>Below</span>
        <div className="flex h-5 items-center gap-3">
          <span>One</span>
          <Separator orientation="vertical" />
          <span>Two</span>
          <Separator orientation="vertical" />
          <span>Three</span>
        </div>
      </div>
    </Block>
  );
}

function Scrolling() {
  return (
    <Block
      title="Scroll area"
      note="The first link makes the scrolling region reachable with the keyboard."
    >
      <ScrollArea className="h-40 max-w-sm rounded-lg border">
        <div className="grid gap-2 p-3 text-sm">
          <a href="#elements-scroll" className="underline">
            A link inside the area
          </a>
          {Array.from({ length: 12 }, (_, index) => index + 1).map((line) => (
            <p key={line} className="break-words">
              Line {line}. {line === 4 ? longText : "Some text to scroll."}
            </p>
          ))}
        </div>
      </ScrollArea>
    </Block>
  );
}

function Resizing() {
  return (
    <Block title="Resizable panels">
      <div className="grid gap-4">
        <ResizablePanelGroup
          orientation="horizontal"
          aria-label="Horizontal panels"
          className="h-32 max-w-full rounded-lg border"
        >
          <ResizablePanel id="left" defaultSize="40%">
            <div className="p-3 text-sm">Left</div>
          </ResizablePanel>
          <ResizableHandle withHandle aria-label="Resize the left panel" />
          <ResizablePanel id="right" defaultSize="60%">
            <div className="p-3 text-sm">Right</div>
          </ResizablePanel>
        </ResizablePanelGroup>
        <ResizablePanelGroup
          orientation="vertical"
          aria-label="Vertical panels"
          className="h-48 max-w-full rounded-lg border"
        >
          <ResizablePanel id="top" defaultSize="50%">
            <div className="p-3 text-sm">Top</div>
          </ResizablePanel>
          <ResizableHandle aria-label="Resize the top panel" />
          <ResizablePanel id="bottom" defaultSize="50%">
            <div className="p-3 text-sm">Bottom</div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </Block>
  );
}

function Carousels() {
  return (
    <Block
      title="Carousel"
      note="The arrows sit outside the slides, so the demo leaves room for them."
    >
      <div className="grid gap-10 px-12">
        <Carousel aria-label="Horizontal carousel" className="max-w-xs">
          <CarouselContent>
            {[1, 2, 3].map((number) => (
              <CarouselItem key={number} aria-label={`${number} of 3`}>
                <div className="flex h-24 items-center justify-center rounded-lg border text-sm">
                  Slide {number}
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
        <Carousel aria-label="Vertical carousel" orientation="vertical" className="max-w-xs py-12">
          <CarouselContent className="h-32">
            {[1, 2].map((number) => (
              <CarouselItem key={number} aria-label={`${number} of 2`}>
                <div className="flex h-28 items-center justify-center break-words rounded-lg border text-sm">
                  {number === 2 ? longText : "Slide 1"}
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </div>
    </Block>
  );
}

function Directions() {
  return (
    <Block title="Direction" note="Right to left: icons that point forward flip.">
      <DirectionProvider direction="rtl">
        <div dir="rtl" className="grid max-w-md gap-3">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious href="#rtl-1" />
              </PaginationItem>
              <PaginationItem>
                <PaginationLink href="#rtl-1" isActive>
                  1
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationNext href="#rtl-2" />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
          <Button variant="outline" className="w-fit">
            A button in a right to left page
          </Button>
        </div>
      </DirectionProvider>
    </Block>
  );
}

function LayoutPage() {
  return (
    <Page>
      <Ratios />
      <Separators />
      <Scrolling />
      <Resizing />
      <Carousels />
      <Directions />
    </Page>
  );
}

export const layout: Section = {
  id: "elements-layout",
  group: "Elements",
  title: "Layout primitives",
  Content: LayoutPage,
};
