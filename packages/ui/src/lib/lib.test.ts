import { describe, expect, it } from "vitest";
import { cn } from "./cn";
import { loadHighlighter } from "./highlighter";

describe("cn", () => {
  it("lets a later Tailwind class win and drops falsy values", () => {
    expect(cn("p-2 text-sm", false, undefined, "p-4")).toBe("text-sm p-4");
  });
});

describe("highlighter", () => {
  it("returns null for a language that is not listed", async () => {
    expect(await loadHighlighter("klingon")).toBeNull();
  });

  it("highlights a listed language into one node list per line with theme colors", async () => {
    const highlighter = await loadHighlighter("ts");
    const result = highlighter?.highlight("const a = 1;\nlet b;");

    expect(result?.lines).toHaveLength(2);
    expect(result?.state).toBeTruthy();
  });

  it("continues from a previous grammar state", async () => {
    const highlighter = await loadHighlighter("typescript");
    const first = highlighter?.highlight("const a = `");
    const second = highlighter?.highlight("text`;", first?.state);

    expect(second?.lines).toHaveLength(1);
  });
});
