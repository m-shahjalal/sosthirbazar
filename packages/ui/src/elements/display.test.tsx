import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { AspectRatio } from "./aspect-ratio";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "./attachment";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount } from "./avatar";
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "./bubble";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";
import { DirectionProvider, useDirection } from "./direction";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./item";
import { Marker, MarkerContent, MarkerIcon } from "./marker";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "./message";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./resizable";
import { ScrollArea } from "./scroll-area";
import { Separator } from "./separator";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

afterEach(() => {
  cleanup();
});

describe("Card", () => {
  it("renders its sections", () => {
    renderUi(
      <Card size="sm">
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Description</CardDescription>
          <CardAction>
            <button type="button">Edit</button>
          </CardAction>
        </CardHeader>
        <CardContent>Body</CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>,
    );

    for (const text of ["Title", "Description", "Body", "Footer"]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  });
});

describe("Avatar", () => {
  it("shows the fallback when there is no image", () => {
    renderUi(
      <AvatarGroup>
        <Avatar size="lg">
          <AvatarFallback>AL</AvatarFallback>
          <AvatarBadge />
        </Avatar>
        <AvatarGroupCount>+3</AvatarGroupCount>
      </AvatarGroup>,
    );

    expect(screen.getByText("AL")).toBeTruthy();
    expect(screen.getByText("+3")).toBeTruthy();
  });
});

describe("Empty", () => {
  it("renders the media, title, description and content", () => {
    renderUi(
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">i</EmptyMedia>
          <EmptyTitle>No items</EmptyTitle>
          <EmptyDescription>Add one.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <button type="button">Add</button>
        </EmptyContent>
      </Empty>,
    );

    expect(screen.getByText("No items")).toBeTruthy();
    expect(screen.getByText("Add one.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
  });
});

describe("Item", () => {
  it("renders a group of items without inventing list semantics", () => {
    const { container } = renderUi(
      <ItemGroup>
        <Item variant="outline" size="sm">
          <ItemMedia variant="icon">i</ItemMedia>
          <ItemContent>
            <ItemHeader>Header</ItemHeader>
            <ItemTitle>Name</ItemTitle>
            <ItemDescription>About</ItemDescription>
            <ItemFooter>Foot</ItemFooter>
          </ItemContent>
          <ItemActions>
            <button type="button">Open</button>
          </ItemActions>
        </Item>
        <ItemSeparator />
      </ItemGroup>,
    );

    expect(container.querySelector("[data-slot=item-group]")?.getAttribute("role")).toBeNull();
    expect(screen.getByText("Name")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open" })).toBeTruthy();
  });

  it("can render as a link", () => {
    renderUi(<Item render={<a href="/x">Go</a>} />);
    expect(screen.getByRole("link", { name: "Go" })).toBeTruthy();
  });
});

describe("Marker", () => {
  it("renders content with a hidden decorative icon", () => {
    const { container } = renderUi(
      <Marker variant="separator">
        <MarkerIcon>*</MarkerIcon>
        <MarkerContent>Today</MarkerContent>
      </Marker>,
    );

    expect(screen.getByText("Today")).toBeTruthy();
    expect(container.querySelector("[data-slot=marker-icon]")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });
});

describe("Message and Bubble", () => {
  it("renders a conversation turn", () => {
    renderUi(
      <MessageGroup>
        <Message align="end">
          <MessageAvatar>Me</MessageAvatar>
          <MessageContent>
            <MessageHeader>Ada</MessageHeader>
            <BubbleGroup>
              <Bubble variant="secondary" align="end">
                <BubbleContent>Hello</BubbleContent>
                <BubbleReactions>+1</BubbleReactions>
              </Bubble>
            </BubbleGroup>
            <MessageFooter>10:00</MessageFooter>
          </MessageContent>
        </Message>
      </MessageGroup>,
    );

    for (const text of ["Me", "Ada", "Hello", "+1", "10:00"]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
  });

  it("makes an interactive bubble a real button", async () => {
    const onClick = vi.fn();
    const { user } = renderUi(
      <Bubble>
        <BubbleContent render={<button type="button" onClick={onClick} />}>Open</BubbleContent>
      </Bubble>,
    );

    await user.click(screen.getByRole("button", { name: "Open" }));
    screen.getByRole("button", { name: "Open" }).focus();
    await user.keyboard("{Enter}");

    expect(onClick).toHaveBeenCalledTimes(2);
  });
});

describe("Attachment", () => {
  it("renders a file with a trigger and an action that work separately", async () => {
    const onOpen = vi.fn();
    const onRemove = vi.fn();
    const { user } = renderUi(
      <AttachmentGroup>
        <Attachment state="done">
          <AttachmentMedia>F</AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>report.pdf</AttachmentTitle>
            <AttachmentDescription>2 MB</AttachmentDescription>
          </AttachmentContent>
          <AttachmentTrigger aria-label="Open report.pdf" onClick={onOpen} />
          <AttachmentActions>
            <AttachmentAction aria-label="Remove report.pdf" onClick={onRemove}>
              x
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>
      </AttachmentGroup>,
    );

    await user.click(screen.getByRole("button", { name: "Open report.pdf" }));
    await user.click(screen.getByRole("button", { name: "Remove report.pdf" }));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.getByText("2 MB")).toBeTruthy();
  });

  it("keeps the state as data and stays inert when an action is disabled", async () => {
    const onRemove = vi.fn();
    const { user, container } = renderUi(
      <Attachment state="error">
        <AttachmentActions>
          <AttachmentAction aria-label="Remove" disabled onClick={onRemove}>
            x
          </AttachmentAction>
        </AttachmentActions>
      </Attachment>,
    );

    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(onRemove).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLElement>("[data-slot=attachment]")?.dataset.state).toBe(
      "error",
    );
  });
});

describe("Table", () => {
  it("is a table with a caption, headers and cells", () => {
    renderUi(
      <Table>
        <TableCaption>People</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Ada</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );

    expect(screen.getByRole("table", { name: "People" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Ada" })).toBeTruthy();
  });
});

function Reader() {
  return <output>{useDirection()}</output>;
}

describe("Separator, AspectRatio, ScrollArea and Direction", () => {
  it("renders a separator with its orientation", () => {
    renderUi(<Separator orientation="vertical" />);
    expect(screen.getByRole("separator").getAttribute("aria-orientation")).toBe("vertical");
  });

  it("sets the ratio as a style value", () => {
    const { container } = renderUi(<AspectRatio ratio={16 / 9}>Frame</AspectRatio>);
    const frame = container.querySelector<HTMLElement>("[data-slot=aspect-ratio]");

    expect(frame?.style.getPropertyValue("--ratio")).toBe(String(16 / 9));
  });

  it("renders the content of a scroll area", () => {
    renderUi(
      <ScrollArea className="h-10">
        <p>Long text</p>
      </ScrollArea>,
    );
    expect(screen.getByText("Long text")).toBeTruthy();
  });

  it("provides the text direction", () => {
    renderUi(
      <DirectionProvider direction="rtl">
        <Reader />
      </DirectionProvider>,
    );

    expect(screen.getByText("rtl")).toBeTruthy();
  });
});

describe("Resizable", () => {
  it("renders panels with a separator handle that can be focused", async () => {
    const { user } = renderUi(
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel defaultSize={50}>Left</ResizablePanel>
        <ResizableHandle withHandle aria-label="Resize panels" />
        <ResizablePanel defaultSize={50}>Right</ResizablePanel>
      </ResizablePanelGroup>,
    );

    expect(screen.getByText("Left")).toBeTruthy();
    expect(screen.getByText("Right")).toBeTruthy();
    const handle = screen.getByRole("separator", { name: "Resize panels" });

    await user.tab();
    expect(document.activeElement).toBe(handle);
  });
});
