import { describe, expect, it } from "vitest";

import { orderBySlugs, parseSaved, pushRecent, toggleSaved } from "./saved-list";

describe("parseSaved", () => {
  it("reads a list and drops junk and duplicates", () => {
    expect(parseSaved('["a","b","a",1,""]', 10)).toEqual(["a", "b"]);
  });
  it("survives bad input and caps the length", () => {
    expect(parseSaved(null, 5)).toEqual([]);
    expect(parseSaved("{", 5)).toEqual([]);
    expect(parseSaved('{"a":1}', 5)).toEqual([]);
    expect(parseSaved('["a","b","c"]', 2)).toEqual(["a", "b"]);
  });
});

describe("toggleSaved", () => {
  it("adds at the front and removes", () => {
    expect(toggleSaved(["a"], "b", 5)).toEqual(["b", "a"]);
    expect(toggleSaved(["b", "a"], "b", 5)).toEqual(["a"]);
  });
  it("respects the cap", () => {
    expect(toggleSaved(["a", "b"], "c", 2)).toEqual(["c", "a"]);
  });
});

describe("pushRecent", () => {
  it("moves a seen slug to the front without duplicates", () => {
    expect(pushRecent(["a", "b", "c"], "c", 5)).toEqual(["c", "a", "b"]);
    expect(pushRecent(["a", "b"], "z", 2)).toEqual(["z", "a"]);
  });
});

describe("orderBySlugs", () => {
  it("follows the slug order and skips missing cards", () => {
    expect(orderBySlugs([{ slug: "a" }, { slug: "b" }], ["b", "x", "a"]).map((c) => c.slug)).toEqual(["b", "a"]);
  });
});
