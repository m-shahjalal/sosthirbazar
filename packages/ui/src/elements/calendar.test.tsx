import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { Calendar } from "./calendar";

afterEach(() => {
  cleanup();
});

const month = new Date(2026, 0, 1);

describe("Calendar", () => {
  it("renders a month grid with named navigation buttons", () => {
    renderUi(<Calendar mode="single" defaultMonth={month} />);

    expect(screen.getByRole("grid")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to the previous month" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to the next month" })).toBeTruthy();
  });

  it("names the navigation in Bangla", () => {
    renderUi(<Calendar mode="single" defaultMonth={month} />, "bn");

    expect(screen.getByRole("button", { name: "আগের মাসে যান" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "পরের মাসে যান" })).toBeTruthy();
  });

  it("changes the month with the next and previous buttons", async () => {
    const { user } = renderUi(<Calendar mode="single" defaultMonth={month} />);

    expect(screen.getByText("January 2026")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Go to the next month" }));
    expect(screen.getByText("February 2026")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Go to the previous month" }));
    expect(screen.getByText("January 2026")).toBeTruthy();
  });

  it("selects a day by click and reports it", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(<Calendar mode="single" defaultMonth={month} onSelect={onSelect} />);

    await user.click(screen.getByRole("button", { name: /January 15, 2026/ }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    const picked = onSelect.mock.calls[0]?.[0];
    expect(picked instanceof Date ? picked.getDate() : null).toBe(15);
  });

  it("announces the selected day in English and Bangla", () => {
    renderUi(<Calendar mode="single" defaultMonth={month} selected={new Date(2026, 0, 15)} />);
    expect(screen.getByRole("button", { name: /January 15, 2026, selected/ })).toBeTruthy();

    cleanup();
    renderUi(
      <Calendar mode="single" defaultMonth={month} selected={new Date(2026, 0, 15)} />,
      "bn",
    );
    expect(screen.getByRole("button", { name: /নির্বাচিত/ })).toBeTruthy();
  });

  it("moves between days with the arrow keys", async () => {
    const { user } = renderUi(
      <Calendar mode="single" defaultMonth={month} selected={new Date(2026, 0, 15)} />,
    );

    screen.getByRole("button", { name: /January 15, 2026/ }).focus();
    await user.keyboard("{ArrowRight}");

    expect(document.activeElement).toBe(screen.getByRole("button", { name: /January 16, 2026/ }));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /January 23, 2026/ }));
  });

  it("does not select a disabled day", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(
      <Calendar
        mode="single"
        defaultMonth={month}
        onSelect={onSelect}
        disabled={{ before: new Date(2026, 0, 10) }}
      />,
    );

    const day = screen.getByRole("button", { name: /January 5, 2026/ }) as HTMLButtonElement;
    expect(day.disabled).toBe(true);
    await user.click(day);

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("names the month and year dropdowns", () => {
    renderUi(<Calendar mode="single" defaultMonth={month} captionLayout="dropdown" />);

    expect(screen.getByRole("combobox", { name: "Choose the month" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Choose the year" })).toBeTruthy();
  });
});
