import { Calendar } from "@sosthirbazar/ui/elements/calendar";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegendContent,
  ChartTooltipContent,
} from "@sosthirbazar/ui/elements/chart";
import { useState } from "react";
import type { Section } from "../types";
import { Block, Page } from "./shared";

type DateRange = { from: Date | undefined; to?: Date | undefined };

// Fixed dates, so that the server and the browser draw the same page.
const today = new Date(2026, 0, 15);
const month = new Date(2026, 0, 1);

function Single() {
  const [selected, setSelected] = useState<Date | undefined>(new Date(2026, 0, 20));
  return (
    <Calendar
      mode="single"
      selected={selected}
      onSelect={setSelected}
      defaultMonth={month}
      today={today}
    />
  );
}

function Range() {
  const [selected, setSelected] = useState<DateRange | undefined>({
    from: new Date(2026, 0, 10),
    to: new Date(2026, 0, 14),
  });
  return (
    <Calendar
      mode="range"
      selected={selected}
      onSelect={setSelected}
      defaultMonth={month}
      today={today}
    />
  );
}

function Multiple() {
  const [selected, setSelected] = useState<Date[] | undefined>([
    new Date(2026, 0, 5),
    new Date(2026, 0, 6),
  ]);
  return (
    <Calendar
      mode="multiple"
      selected={selected}
      onSelect={setSelected}
      defaultMonth={month}
      today={today}
    />
  );
}

function Calendars() {
  return (
    <Block title="Calendar" note="Today is fixed to 15 January 2026.">
      <div className="flex min-w-0 flex-wrap items-start gap-4">
        <Single />
        <Range />
        <Multiple />
        <Calendar
          mode="single"
          defaultMonth={month}
          today={today}
          disabled={[{ before: new Date(2026, 0, 8) }, new Date(2026, 0, 20)]}
          showWeekNumber
          showOutsideDays={false}
        />
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(2025, 0)}
          endMonth={new Date(2027, 11)}
          defaultMonth={month}
          today={today}
          buttonVariant="outline"
        />
      </div>
    </Block>
  );
}

const config = {
  desktop: { label: "Desktop", color: "var(--color-chart-1)" },
  mobile: { label: "Mobile", color: "var(--color-chart-2)" },
} satisfies ChartConfig;

const data = [
  { month: "January", desktop: 186, mobile: 80 },
  { month: "February", desktop: 305, mobile: 200 },
  { month: "March", desktop: 237, mobile: 120 },
  { month: "April", desktop: 73, mobile: 190 },
  { month: "May", desktop: 209, mobile: 130 },
];

/** Receives its size from the chart container, as a chart of the charting library would. */
function Bars({ width = 320, height = 200 }: { width?: number; height?: number }) {
  const max = 320;
  const slot = width / data.length;
  const bar = Math.max(slot / 3, 4);
  const summary = data
    .map((row) => `${row.month}: desktop ${row.desktop}, mobile ${row.mobile}`)
    .join("; ");
  return (
    <svg width={width} height={height} role="img" aria-label={`Visitors by month. ${summary}.`}>
      {data.map((row, index) => (
        <g key={row.month}>
          <rect
            x={index * slot + slot / 2 - bar}
            y={height - (row.desktop / max) * height}
            width={bar}
            height={(row.desktop / max) * height}
            rx={3}
            fill="var(--color-desktop)"
          />
          <rect
            x={index * slot + slot / 2}
            y={height - (row.mobile / max) * height}
            width={bar}
            height={(row.mobile / max) * height}
            rx={3}
            fill="var(--color-mobile)"
          />
        </g>
      ))}
    </svg>
  );
}

function Parts() {
  return (
    <div className="grid gap-3 text-sm">
      <ChartTooltipContent
        active
        label="January"
        payload={[
          {
            graphicalItemId: "desktop",
            name: "desktop",
            dataKey: "desktop",
            value: 186,
            color: "var(--color-desktop)",
            payload: { month: "January" },
          },
          {
            graphicalItemId: "mobile",
            name: "mobile",
            dataKey: "mobile",
            value: 80,
            color: "var(--color-mobile)",
            payload: { month: "January" },
          },
        ]}
      />
      <ChartLegendContent
        payload={[
          { value: "desktop", dataKey: "desktop", color: "var(--color-desktop)", type: "square" },
          { value: "mobile", dataKey: "mobile", color: "var(--color-mobile)", type: "square" },
        ]}
      />
    </div>
  );
}

function Charts() {
  return (
    <Block
      title="Chart"
      note="The chart is drawn with plain SVG inside the container, since the charting library is not a dependency of the app. The tooltip and legend contents are shown on their own."
    >
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <ChartContainer config={config} className="min-h-48 w-full">
          <Bars />
        </ChartContainer>
        <ChartContainer config={config} className="w-full">
          <Parts />
        </ChartContainer>
      </div>
    </Block>
  );
}

function DatesChartsPage() {
  return (
    <Page>
      <Calendars />
      <Charts />
    </Page>
  );
}

export const datesCharts: Section = {
  id: "elements-dates-charts",
  group: "Elements",
  title: "Dates and charts",
  Content: DatesChartsPage,
};
