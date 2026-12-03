import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegendContent,
  ChartStyle,
  ChartTooltipContent,
} from "./chart";

// Recharts renders its children only once the container has a size, which jsdom cannot measure.
class SizedResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ target, contentRect: { width: 400, height: 300 } } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    );
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", SizedResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const config = {
  desktop: { label: "Desktop", color: "#112233" },
  mobile: { label: "Mobile", theme: { light: "#aabbcc", dark: "#ddeeff" } },
} satisfies ChartConfig;

describe("ChartStyle", () => {
  it("writes light and dark colors under a selector that matches the theme attribute", () => {
    const { container } = renderUi(<ChartStyle id="chart-x" config={config} />);
    const css = container.querySelector("style")?.textContent ?? "";

    expect(css).toContain(
      "[data-chart=chart-x] { --color-desktop: #112233; --color-mobile: #aabbcc;}",
    );
    expect(css).toContain(
      "[data-theme=dark] [data-chart=chart-x] { --color-desktop: #112233; --color-mobile: #ddeeff;}",
    );
  });

  it("drops a color that could break out of the style element", () => {
    const { container } = renderUi(
      <ChartStyle
        id="chart-x"
        config={{ bad: { color: "red; } body { display: none" }, worse: { color: "</style>" } }}
      />,
    );
    const css = container.querySelector("style")?.textContent ?? "";

    expect(css).not.toContain("display");
    expect(css).not.toContain("</style>");
  });

  it("renders nothing without colors", () => {
    const { container } = renderUi(
      <ChartStyle id="chart-x" config={{ plain: { label: "Plain" } }} />,
    );
    expect(container.querySelector("style")).toBeNull();
  });
});

describe("ChartContainer", () => {
  it("renders a chart wrapper with a safe, unique id", () => {
    const { container } = renderUi(
      <ChartContainer config={config} id={'a"b c'}>
        <div>content</div>
      </ChartContainer>,
    );
    const chart = container.querySelector<HTMLElement>("[data-slot=chart]");

    expect(chart?.dataset.chart).toBe("chart-abc");
    expect(chart?.querySelector("style")?.textContent).toContain("[data-chart=chart-abc]");
  });
});

describe("ChartTooltipContent", () => {
  const payload = [
    {
      name: "desktop",
      dataKey: "desktop",
      value: 1234.5,
      color: "#112233",
      payload: {},
      graphicalItemId: "g",
    },
    {
      name: "mobile",
      dataKey: "mobile",
      value: 20,
      color: "#aabbcc",
      payload: {},
      graphicalItemId: "g",
    },
  ];

  it("lists each series with its label and a formatted value", () => {
    renderUi(
      <ChartContainer config={config}>
        <ChartTooltipContent active payload={payload} label="Jan" />
      </ChartContainer>,
    );

    expect(screen.getByText("Desktop")).toBeTruthy();
    expect(screen.getByText("Mobile")).toBeTruthy();
    expect(screen.getByText("1,234.5")).toBeTruthy();
  });

  it("formats numbers for the active language", () => {
    renderUi(
      <ChartContainer config={config}>
        <ChartTooltipContent active payload={payload} />
      </ChartContainer>,
      "bn",
    );

    expect(screen.getByText("১,২৩৪.৫")).toBeTruthy();
  });

  it("renders nothing when it is not active", () => {
    const { container } = renderUi(
      <ChartContainer config={config}>
        <ChartTooltipContent active={false} payload={payload} />
      </ChartContainer>,
    );

    expect(container.textContent).not.toContain("Desktop");
  });
});

describe("ChartLegendContent", () => {
  it("shows the label of each series", () => {
    renderUi(
      <ChartContainer config={config}>
        <ChartLegendContent
          payload={[
            { value: "desktop", dataKey: "desktop", color: "#112233", type: "square" },
            { value: "mobile", dataKey: "mobile", color: "#aabbcc", type: "square" },
          ]}
        />
      </ChartContainer>,
    );

    expect(screen.getByText("Desktop")).toBeTruthy();
    expect(screen.getByText("Mobile")).toBeTruthy();
  });
});
