import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InfoCard } from "./sample";

const items = [
  { id: "a", label: "Alpha", value: "One" },
  { id: "b", label: "Beta", value: "Two" },
];

afterEach(() => {
  cleanup();
});

describe("InfoCard", () => {
  it("renders a region named by its heading", () => {
    render(<InfoCard heading="Title" description="Desc" items={items} />);
    expect(screen.getByRole("region", { name: "Title" })).toBeTruthy();
  });

  it("shows the description", () => {
    render(<InfoCard heading="Title" description="Some description" items={items} />);
    expect(screen.getByText("Some description")).toBeTruthy();
  });

  it("renders each label and value in dt/dd", () => {
    const { container } = render(<InfoCard heading="Title" description="Desc" items={items} />);
    const dts = [...container.querySelectorAll("dl dt")].map((n) => n.textContent);
    const dds = [...container.querySelectorAll("dl dd")].map((n) => n.textContent);
    expect(dts).toEqual(["Alpha", "Beta"]);
    expect(dds).toEqual(["One", "Two"]);
  });

  it("renders no dl when items are empty", () => {
    const { container } = render(<InfoCard heading="Title" description="Desc" items={[]} />);
    expect(container.querySelector("dl")).toBeNull();
  });

  it("uses unique ids for two instances", () => {
    const { container } = render(
      <>
        <InfoCard heading="First" description="D1" items={items} />
        <InfoCard heading="Second" description="D2" items={items} />
      </>,
    );
    const ids = [...container.querySelectorAll("h2")].map((h) => h.id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe("");
    expect(ids[0]).not.toBe(ids[1]);
    expect(screen.getByRole("region", { name: "First" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Second" })).toBeTruthy();
  });
});
