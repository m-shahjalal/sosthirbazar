import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalStorageViews } from "./saved-views";

interface Q {
  term: string;
}

function parse(input: unknown): Q | null {
  if (typeof input === "object" && input !== null && "term" in input) {
    const { term } = input;
    return typeof term === "string" ? { term } : null;
  }
  return null;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("createLocalStorageViews", () => {
  it("saves, lists and removes views", async () => {
    const views = createLocalStorageViews("k1", parse);
    const saved = await views.save({ name: " Mine ", query: { term: "x" } });
    expect(saved.name).toBe("Mine");
    expect(await views.list()).toEqual([saved]);
    expect(await createLocalStorageViews("k1", parse).list()).toEqual([saved]);
    await views.remove(saved.id);
    expect(await views.list()).toEqual([]);
  });

  it("returns an empty list for corrupt JSON", async () => {
    window.localStorage.setItem("k2", "{not json");
    expect(await createLocalStorageViews("k2", parse).list()).toEqual([]);
  });

  it("returns an empty list when the stored value is not an array", async () => {
    window.localStorage.setItem("k3", JSON.stringify({ a: 1 }));
    expect(await createLocalStorageViews("k3", parse).list()).toEqual([]);
  });

  it("drops entries that fail validation and keeps valid ones", async () => {
    window.localStorage.setItem(
      "k4",
      JSON.stringify([
        { id: "1", name: "ok", query: { term: "a" } },
        { id: 2, name: "bad id", query: { term: "a" } },
        { id: "3", name: "", query: { term: "a" } },
        { id: "4", name: "bad query", query: { term: 5 } },
        { id: "1", name: "duplicate", query: { term: "b" } },
        "junk",
        null,
      ]),
    );
    expect(await createLocalStorageViews("k4", parse).list()).toEqual([
      { id: "1", name: "ok", query: { term: "a" } },
    ]);
  });

  it("works in memory when storage is blocked", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    const views = createLocalStorageViews("k5", parse);
    expect(await views.list()).toEqual([]);
    const saved = await views.save({ name: "Temp", query: { term: "t" } });
    expect(await views.list()).toEqual([saved]);
  });

  it("works in memory when reading the storage object itself throws", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("denied");
    });
    const views = createLocalStorageViews("k6", parse);
    expect(await views.list()).toEqual([]);
    const saved = await views.save({ name: "Temp", query: { term: "t" } });
    expect(await views.list()).toEqual([saved]);
    vi.restoreAllMocks();
  });
});
