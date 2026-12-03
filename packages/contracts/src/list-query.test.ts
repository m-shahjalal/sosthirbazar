import { describe, expect, it } from "vitest";
import { createListQuery, lastPage, withFilters, withPageSize } from "./list-query";

const list = createListQuery({
  sortIds: ["name", "email", "status", "createdAt"],
  filterIds: ["name", "status"],
});
const defaults = { page: 1, pageSize: 20, sort: [], filters: {} };
const valid = {
  page: 3,
  pageSize: 50,
  sort: [{ id: "name", desc: true }],
  filters: { status: ["active"] },
};

describe("parse", () => {
  it("applies defaults", () => {
    expect(list.parse({})).toEqual(defaults);
  });

  it.each([null, undefined, "text", 5, []])("survives non-object input %j", (input) => {
    expect(list.parse(input)).toEqual(defaults);
  });

  it("accepts valid values", () => {
    expect(list.parse(valid)).toEqual(valid);
  });

  it.each([0, -1, 1.5, "2", "abc", Number.NaN, 1e300])("rejects page %j only", (page) => {
    expect(list.parse({ ...valid, page })).toEqual({ ...valid, page: 1 });
  });

  it.each([10, 20, 50, 100])("accepts page size %i", (pageSize) => {
    expect(list.parse({ pageSize }).pageSize).toBe(pageSize);
  });

  it.each([0, 15, 1000, "20"])("rejects page size %j only", (pageSize) => {
    expect(list.parse({ ...valid, pageSize })).toEqual({ ...valid, pageSize: 20 });
  });

  it("accepts three sorts", () => {
    const sort = ["name", "email", "status"].map((id) => ({ id, desc: false }));
    expect(list.parse({ sort }).sort).toEqual(sort);
  });

  it.each([
    [["name", "email", "status", "createdAt"].map((id) => ({ id, desc: false }))],
    [[{ id: "password", desc: false }]],
    [[{ id: "name" }]],
    [
      [
        { id: "name", desc: true },
        { id: "name", desc: false },
      ],
    ],
    ["name"],
  ])("rejects sort %j only", (sort) => {
    expect(list.parse({ ...valid, sort })).toEqual({ ...valid, sort: [] });
  });

  it("accepts fifty filter values", () => {
    const status = Array.from({ length: 50 }, String);
    expect(list.parse({ filters: { status } }).filters).toEqual({ status });
  });

  it.each([
    [{ status: Array.from({ length: 51 }, String) }],
    [{ password: ["x"] }],
    [{ status: "active" }],
    [{ status: [1] }],
    [[]],
    [JSON.parse('{"__proto__":["x"]}')],
  ])("rejects filters %j only", (filters) => {
    expect(list.parse({ ...valid, filters })).toEqual({ ...valid, filters: {} });
  });
});

describe("toSearch", () => {
  it("omits defaults", () => {
    expect(list.toSearch(list.parse({}))).toEqual({});
  });

  it("omits empty filters", () => {
    expect(list.toSearch(list.parse({ filters: { status: [] } }))).toEqual({});
  });

  it("round-trips", () => {
    expect(list.parse(list.toSearch(list.parse(valid)))).toEqual(valid);
  });
});

describe("changes", () => {
  it("resets the page when filters or page size change", () => {
    const query = list.parse(valid);
    expect(withFilters(query, { name: ["a"] })).toEqual({
      ...valid,
      page: 1,
      filters: { name: ["a"] },
    });
    expect(withPageSize(query, 10)).toEqual({ ...valid, page: 1, pageSize: 10 });
  });

  it.each([
    [0, 20, 1],
    [1, 20, 1],
    [20, 20, 1],
    [21, 20, 2],
  ])("last page of %i by %i is %i", (total, size, expected) => {
    expect(lastPage(total, size)).toBe(expected);
  });
});
