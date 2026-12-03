import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "./trace";

afterEach(() => {
  cleanup();
});

function AccordionExample({ onValueChange }: { onValueChange?: (value: unknown[]) => void }) {
  return (
    <Accordion onValueChange={onValueChange}>
      <AccordionItem value="a">
        <AccordionTrigger>Question A</AccordionTrigger>
        <AccordionContent>Answer A</AccordionContent>
      </AccordionItem>
      <AccordionItem value="b">
        <AccordionTrigger>Question B</AccordionTrigger>
        <AccordionContent>Answer B</AccordionContent>
      </AccordionItem>
      <AccordionItem value="c" disabled>
        <AccordionTrigger>Question C</AccordionTrigger>
        <AccordionContent>Answer C</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

describe("Accordion", () => {
  it("has triggers that report whether they are expanded", async () => {
    const { user } = renderUi(<AccordionExample />);
    const trigger = screen.getByRole("button", { name: "Question A" });

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Answer A")).toBeTruthy();
  });

  it("opens with Enter and Space", async () => {
    const { user } = renderUi(<AccordionExample />);
    const a = screen.getByRole("button", { name: "Question A" });

    a.focus();
    await user.keyboard("{Enter}");
    expect(a.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard(" ");
    expect(a.getAttribute("aria-expanded")).toBe("false");
  });

  it("reports value changes and ignores a disabled item", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<AccordionExample onValueChange={onValueChange} />);

    await user.click(screen.getByRole("button", { name: "Question B" }));
    expect(onValueChange.mock.calls[0]?.[0]).toEqual(["b"]);

    await user.click(screen.getByRole("button", { name: "Question C" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });
});

describe("Collapsible", () => {
  it("toggles its panel from the trigger with click and keyboard", async () => {
    const { user } = renderUi(
      <Collapsible>
        <CollapsibleTrigger>More</CollapsibleTrigger>
        <CollapsibleContent>Hidden text</CollapsibleContent>
      </Collapsible>,
    );
    const trigger = screen.getByRole("button", { name: "More" });

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Hidden text")).toBeTruthy();

    await user.keyboard("{Enter}");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("follows the controlled open value", async () => {
    const onOpenChange = vi.fn();
    const { user } = renderUi(
      <Collapsible open={false} onOpenChange={onOpenChange}>
        <CollapsibleTrigger>More</CollapsibleTrigger>
        <CollapsibleContent>Hidden text</CollapsibleContent>
      </Collapsible>,
    );
    const trigger = screen.getByRole("button", { name: "More" });

    await user.click(trigger);

    expect(onOpenChange.mock.calls[0]?.[0]).toBe(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("cannot be opened when disabled", async () => {
    const { user } = renderUi(
      <Collapsible disabled>
        <CollapsibleTrigger>More</CollapsibleTrigger>
        <CollapsibleContent>Hidden text</CollapsibleContent>
      </Collapsible>,
    );
    const trigger = screen.getByRole("button", { name: "More" });

    await user.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});

function TabsExample({ onValueChange }: { onValueChange?: (value: unknown) => void }) {
  return (
    <Tabs defaultValue="one" onValueChange={onValueChange}>
      <TabsList variant="line">
        <TabsTrigger value="one">One</TabsTrigger>
        <TabsTrigger value="two">Two</TabsTrigger>
        <TabsTrigger value="three" disabled>
          Three
        </TabsTrigger>
      </TabsList>
      <TabsContent value="one">Panel one</TabsContent>
      <TabsContent value="two">Panel two</TabsContent>
      <TabsContent value="three">Panel three</TabsContent>
    </Tabs>
  );
}

describe("Tabs", () => {
  it("shows the selected tab and its panel", () => {
    renderUi(<TabsExample />);

    expect(screen.getByRole("tablist")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "One" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Panel one");
  });

  it("selects another tab with a click", async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<TabsExample onValueChange={onValueChange} />);

    await user.click(screen.getByRole("tab", { name: "Two" }));

    expect(onValueChange.mock.calls[0]?.[0]).toBe("two");
    expect(screen.getByText("Panel two")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
  });

  it("moves to the next tab with the arrow key", async () => {
    const { user } = renderUi(<TabsExample />);

    screen.getByRole("tab", { name: "One" }).focus();
    await user.keyboard("{ArrowRight}");

    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Two" }));
  });

  it("marks the disabled tab as disabled", () => {
    renderUi(<TabsExample />);
    expect(screen.getByRole("tab", { name: "Three" }).getAttribute("aria-disabled")).toBe("true");
  });
});

describe("Trace", () => {
  it("renders a status line with its title and description", () => {
    renderUi(
      <Trace>
        <TraceLine status="running">
          <TraceIcon>*</TraceIcon>
          <TraceTitle>Reading files</TraceTitle>
          <TraceDescription>3 files</TraceDescription>
        </TraceLine>
      </Trace>,
    );

    expect(screen.getByText("Reading files")).toBeTruthy();
    expect(screen.getByText("3 files")).toBeTruthy();
  });

  it("hides the decorative icon from assistive technology", () => {
    const { container } = renderUi(
      <TraceLine>
        <TraceIcon>*</TraceIcon>
        <TraceTitle>Done</TraceTitle>
      </TraceLine>,
    );

    expect(container.querySelector("[data-slot=trace-icon]")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("expands its details with the trigger", async () => {
    const { user } = renderUi(
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceTitle>Thought</TraceTitle>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>Details</TraceCollapsibleContent>
      </TraceCollapsible>,
    );
    const trigger = screen.getByRole("button", { name: "Thought" });

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Details")).toBeTruthy();
  });
});
