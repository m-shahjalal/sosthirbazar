import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable } from "./data-table";
import { DataTableActionBar } from "./data-table-action-bar";
import { getActionsColumn } from "./data-table-columns";
import { DataTableExportButton } from "./data-table-export-button";
import { DataTableSavedViews } from "./data-table-saved-views";
import { DataTableSkeleton } from "./data-table-skeleton";
import { DataTableSortList } from "./data-table-sort-list";
import { DataTableFacetedFilter, DataTableToolbar } from "./data-table-toolbar";
import type { SavedView, SavedViewAdapter } from "./saved-views";
import { baseQuery, Harness, type Query, renderWithLocale } from "./test-harness";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const facets = [
  {
    id: "status" as const,
    label: "Status",
    multiple: true,
    options: [
      { value: "open", label: "Open", count: 1234 },
      { value: "closed", label: "Closed", count: 5 },
    ],
  },
];

const singleFacet: typeof facets = facets.map((facet) => ({ ...facet, multiple: false }));

function setupToolbar(
  options: { initialQuery?: Query; filters?: typeof facets; locale?: "en" | "bn" } = {},
) {
  const onQuery = vi.fn<(next: Query) => void>();
  const view = renderWithLocale(
    <Harness
      onQuery={onQuery}
      {...(options.initialQuery ? { initialQuery: options.initialQuery } : {})}
    >
      {(api) => (
        <DataTableToolbar
          api={api}
          searchId="q"
          filters={options.filters ?? facets}
          debounceMs={300}
        />
      )}
    </Harness>,
    options.locale,
  );
  return { onQuery, ...view };
}

function typeInto(input: HTMLElement, values: string[]) {
  for (const value of values) fireEvent.change(input, { target: { value } });
}

describe("DataTableToolbar search", () => {
  it("debounces typing into one query change and resets the page", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { onQuery } = setupToolbar({ initialQuery: { ...baseQuery, page: 2 } });
    typeInto(screen.getByRole("searchbox", { name: "Search" }), ["a", "ab", "abc"]);
    expect(onQuery).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(onQuery).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onQuery).toHaveBeenCalledTimes(1);
    expect(onQuery).toHaveBeenCalledWith({ ...baseQuery, page: 1, filters: { q: ["abc"] } });
  });

  it("removes the filter when the text is cleared", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { onQuery } = setupToolbar({ initialQuery: { ...baseQuery, filters: { q: ["abc"] } } });
    typeInto(screen.getByRole("searchbox", { name: "Search" }), [""]);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, filters: {} });
  });

  it("cancels a pending debounce when unmounted", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { onQuery, unmount } = setupToolbar();
    typeInto(screen.getByRole("searchbox", { name: "Search" }), ["a", "ab", "abc"]);
    unmount();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onQuery).not.toHaveBeenCalled();
  });

  it("shows the search text from the query and follows outside changes on reset", async () => {
    const user = userEvent.setup();
    const { onQuery } = setupToolbar({ initialQuery: { ...baseQuery, filters: { q: ["zed"] } } });
    const box = screen.getByRole("searchbox", { name: "Search" });
    expect((box as HTMLInputElement).value).toBe("zed");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, filters: {} });
    expect((box as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();
  });
});

describe("DataTableToolbar facets", () => {
  it("toggles several values in a multi filter and resets the page", async () => {
    const user = userEvent.setup();
    const { onQuery } = setupToolbar({ initialQuery: { ...baseQuery, page: 3 } });
    await user.click(screen.getByRole("button", { name: "Filter by Status" }));
    await user.click(await screen.findByRole("checkbox", { name: /Open/ }));
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      page: 1,
      filters: { status: ["open"] },
    });
    await user.click(screen.getByRole("checkbox", { name: /Closed/ }));
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      page: 1,
      filters: { status: ["open", "closed"] },
    });
    await user.click(screen.getByRole("checkbox", { name: /Open/ }));
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      page: 1,
      filters: { status: ["closed"] },
    });
  });

  it("shows option counts formatted for the locale", async () => {
    const user = userEvent.setup();
    setupToolbar();
    await user.click(screen.getByRole("button", { name: "Filter by Status" }));
    expect(await screen.findByText("1,234")).toBeTruthy();
  });

  it("shows option counts with Bangla digits in bn", async () => {
    const user = userEvent.setup();
    setupToolbar({ locale: "bn" });
    await user.click(screen.getByRole("button", { name: /ফিল্টার/ }));
    expect(await screen.findByText("১,২৩৪")).toBeTruthy();
  });

  it("allows one value in a single filter and clears it", async () => {
    const user = userEvent.setup();
    const { onQuery } = setupToolbar({ filters: singleFacet });
    await user.click(screen.getByRole("button", { name: "Filter by Status" }));
    await user.click(await screen.findByRole("radio", { name: /Open/ }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, filters: { status: ["open"] } });
    await user.click(screen.getByRole("radio", { name: /Closed/ }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, filters: { status: ["closed"] } });
    await user.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, filters: {} });
  });

  it("reset clears all filters", async () => {
    const user = userEvent.setup();
    const { onQuery } = setupToolbar({
      initialQuery: { ...baseQuery, page: 2, filters: { status: ["open"], q: ["x"] } },
    });
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, page: 1, filters: {} });
  });
});

describe("DataTableSortList", () => {
  function setupSort(initialQuery: Query = baseQuery) {
    const onQuery = vi.fn<(next: Query) => void>();
    renderWithLocale(
      <Harness onQuery={onQuery} initialQuery={initialQuery}>
        {(api) => (
          <>
            <DataTable api={api} label="Items" />
            <DataTableSortList api={api} />
          </>
        )}
      </Harness>,
    );
    return { onQuery };
  }

  it("adds, flips and removes sort entries and resets the page", async () => {
    const user = userEvent.setup();
    const { onQuery } = setupSort({ ...baseQuery, page: 2 });
    await user.click(screen.getByRole("button", { name: "Sort" }));
    await user.selectOptions(await screen.findByRole("combobox"), "name");
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      page: 1,
      sort: [{ id: "name", desc: false }],
    });
    await user.click(screen.getByRole("button", { name: "Change direction of Name" }));
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      page: 1,
      sort: [{ id: "name", desc: true }],
    });
    await user.click(screen.getByRole("button", { name: "Remove sort on Name" }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, page: 1, sort: [] });
  });

  it("keeps at most three sort entries, dropping the oldest", async () => {
    const user = userEvent.setup();
    const onQuery = vi.fn<(next: Query) => void>();
    renderWithLocale(
      <Harness onQuery={onQuery}>
        {(api) => (
          <button
            type="button"
            onClick={() =>
              api.setSort([
                { id: "name", desc: false },
                { id: "status", desc: false },
                { id: "name", desc: true },
                { id: "status", desc: true },
              ])
            }
          >
            go
          </button>
        )}
      </Harness>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    expect(onQuery.mock.calls[0]?.[0].sort).toEqual([
      { id: "status", desc: false },
      { id: "name", desc: true },
      { id: "status", desc: true },
    ]);
  });
});

describe("DataTableActionBar", () => {
  function setupBar(
    actions: Parameters<typeof DataTableActionBar>[0]["actions"],
    locale: "en" | "bn" = "en",
  ) {
    return renderWithLocale(
      <Harness>
        {(api) => (
          <DataTable api={api} label="Items">
            <DataTableActionBar api={api} actions={actions} />
          </DataTable>
        )}
      </Harness>,
      locale,
    );
  }

  it("appears with a polite count only when rows are selected, and Escape clears", async () => {
    const user = userEvent.setup();
    setupBar([{ id: "x", label: "Archive", onAction: () => undefined }]);
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement);
    expect(screen.getByRole("region", { name: "Bulk actions" })).toBeTruthy();
    const live = screen
      .getAllByRole("status")
      .find((node) => node.getAttribute("aria-live") === "polite");
    expect(live?.textContent).toBe("1 row selected");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
    expect(live?.textContent).toBe("");
  });

  it("announces the count in Bangla", async () => {
    const user = userEvent.setup();
    setupBar([], "bn");
    await user.click(screen.getAllByRole("checkbox", { name: "সারি নির্বাচন করুন" })[0] as HTMLElement);
    expect(screen.getAllByText("১ টি সারি নির্বাচিত").length).toBeGreaterThan(0);
  });

  it("passes the ids across pages and shows a busy state for async actions", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    const onAction = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    setupBar([{ id: "x", label: "Archive", onAction, clearOnSuccess: true }]);
    const boxes = screen.getAllByRole("checkbox", { name: "Select row" });
    await user.click(boxes[0] as HTMLElement);
    await user.click(boxes[2] as HTMLElement);
    const button = screen.getByRole("button", { name: "Archive" });
    await user.click(button);
    expect(onAction).toHaveBeenCalledWith(["r1", "r3"]);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(true);
    await act(async () => {
      finish();
    });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull());
  });

  it("reports a failing action and recovers", async () => {
    const user = userEvent.setup();
    setupBar([
      {
        id: "x",
        label: "Archive",
        onAction: () => Promise.reject(new Error("nope")),
      },
    ]);
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement);
    await user.click(screen.getByRole("button", { name: "Archive" }));
    expect((await screen.findAllByText("The action failed. Try again.")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Archive" }).hasAttribute("disabled")).toBe(false);
  });

  it("clears with the clear button", async () => {
    const user = userEvent.setup();
    setupBar([]);
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement);
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
  });
});

describe("DataTableExportButton", () => {
  it("calls the exporter with the query only when nothing is selected", async () => {
    const user = userEvent.setup();
    const exporter = vi.fn();
    renderWithLocale(
      <DataTableExportButton query={baseQuery} exporter={exporter} selectedIds={[]} />,
    );
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect(exporter).toHaveBeenCalledWith(baseQuery);
    expect(exporter.mock.calls[0]).toHaveLength(1);
  });

  it("passes selected ids, and is busy until the exporter settles", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    const exporter = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    renderWithLocale(
      <DataTableExportButton query={baseQuery} exporter={exporter} selectedIds={["r1", "r2"]} />,
    );
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect(exporter).toHaveBeenCalledWith(baseQuery, ["r1", "r2"]);
    const busy = screen.getByRole("button", { name: "Exporting" });
    expect(busy.hasAttribute("disabled")).toBe(true);
    await act(async () => {
      finish();
    });
    expect(await screen.findByRole("button", { name: "Export" })).toBeTruthy();
  });

  it("reports a failed export", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <DataTableExportButton query={baseQuery} exporter={() => Promise.reject(new Error("x"))} />,
    );
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect(await screen.findByText("Export failed. Try again.")).toBeTruthy();
  });
});

describe("DataTableSavedViews", () => {
  function memoryAdapter(initial: SavedView<Query>[] = []) {
    let views = initial;
    const adapter: SavedViewAdapter<Query> = {
      list: vi.fn(async () => views),
      save: vi.fn(async ({ name, query }) => {
        const view = { id: `v${views.length + 1}`, name, query };
        views = [...views, view];
        return view;
      }),
      remove: vi.fn(async (id) => {
        views = views.filter((view) => view.id !== id);
      }),
    };
    return adapter;
  }

  it("lists, applies, saves and removes views", async () => {
    const user = userEvent.setup();
    const stored: SavedView<Query> = {
      id: "v0",
      name: "Open ones",
      query: { ...baseQuery, filters: { status: ["open"] } },
    };
    const adapter = memoryAdapter([stored]);
    const onQueryChange = vi.fn();
    renderWithLocale(
      <DataTableSavedViews adapter={adapter} query={baseQuery} onQueryChange={onQueryChange} />,
    );
    await user.click(screen.getByRole("button", { name: "Views" }));
    await user.click(await screen.findByRole("button", { name: "Apply view Open ones" }));
    expect(onQueryChange).toHaveBeenCalledWith(stored.query);

    await user.type(screen.getByRole("textbox", { name: "View name" }), "Mine");
    await user.click(screen.getByRole("button", { name: "Save current view" }));
    expect(adapter.save).toHaveBeenCalledWith({ name: "Mine", query: baseQuery });
    expect(await screen.findByRole("button", { name: "Apply view Mine" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Delete view Open ones" }));
    expect(adapter.remove).toHaveBeenCalledWith("v0");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Apply view Open ones" })).toBeNull(),
    );
  });

  it("shows an empty message and an error when the adapter fails", async () => {
    const user = userEvent.setup();
    const failing: SavedViewAdapter<Query> = {
      list: () => Promise.reject(new Error("down")),
      save: () => Promise.reject(new Error("down")),
      remove: () => Promise.reject(new Error("down")),
    };
    renderWithLocale(
      <DataTableSavedViews adapter={failing} query={baseQuery} onQueryChange={() => undefined} />,
    );
    await user.click(screen.getByRole("button", { name: "Views" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Saved views are unavailable right now.",
    );
  });

  it("shows the empty message when there are no views", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <DataTableSavedViews
        adapter={memoryAdapter()}
        query={baseQuery}
        onQueryChange={() => undefined}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Views" }));
    expect(await screen.findByText("No saved views yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save current view" }).hasAttribute("disabled")).toBe(
      true,
    );
  });
});

describe("getActionsColumn", () => {
  it("is a fixed column with a hidden label and the actions of each row", () => {
    const column = getActionsColumn<{ id: string }>((row) => (
      <button type="button">Edit {row.id}</button>
    ));
    expect(column.id).toBe("actions");
    expect(column.enableSorting).toBe(false);
    expect(column.enableHiding).toBe(false);
    const header = (column.header as () => ReactNode)();
    const cell = (column.cell as (context: { row: { original: { id: string } } }) => ReactNode)({
      row: { original: { id: "r1" } },
    });
    renderWithLocale(
      <>
        {header}
        {cell}
      </>,
      "bn",
    );
    const label = screen.getByText("সারির কাজ");
    expect(label.className).toContain("sr-only");
    expect(screen.getByRole("button", { name: "Edit r1" })).toBeTruthy();
  });
});

describe("DataTableSkeleton", () => {
  it("is a busy, labelled table of placeholders", () => {
    renderWithLocale(<DataTableSkeleton columnCount={3} rowCount={4} />);
    const root = document.querySelector('[data-slot="data-table-skeleton"]');
    expect(root?.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Loading data").tagName).toBe("CAPTION");
    expect(document.querySelectorAll("thead th")).toHaveLength(3);
    expect(document.querySelectorAll('[data-slot="data-table-skeleton-row"]')).toHaveLength(4);
    expect(document.querySelectorAll("tbody td")).toHaveLength(12);
  });

  it("shows ten rows by default and none without rows", () => {
    const { unmount } = renderWithLocale(<DataTableSkeleton columnCount={2} />);
    expect(document.querySelectorAll('[data-slot="data-table-skeleton-row"]')).toHaveLength(10);
    unmount();
    renderWithLocale(<DataTableSkeleton columnCount={2} rowCount={0} />, "bn");
    expect(document.querySelectorAll("tbody tr")).toHaveLength(0);
    expect(screen.getByText("তথ্য লোড হচ্ছে")).toBeTruthy();
  });
});

describe("DataTableFacetedFilter", () => {
  const options = [
    { value: "open", label: "Open", count: 3 },
    { value: "closed", label: "Closed" },
  ];

  it("toggles values of a multiple filter and shows the selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const view = renderWithLocale(
      <DataTableFacetedFilter
        filter={{ label: "Status", options, multiple: true }}
        selected={["open"]}
        onChange={onChange}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Filter by Status" });
    expect(trigger.textContent).toContain("Open");
    expect(screen.getByLabelText("1 selected")).toBeTruthy();
    await user.click(trigger);
    expect(
      (await screen.findByRole("checkbox", { name: /Open/ })).getAttribute("aria-checked"),
    ).toBe("true");
    await user.click(screen.getByRole("checkbox", { name: /Closed/ }));
    expect(onChange).toHaveBeenLastCalledWith(["open", "closed"]);
    await user.click(screen.getByRole("checkbox", { name: /Open/ }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    await user.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    view.unmount();
  });

  it("picks one value of a single filter and says so when there are no options", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const view = renderWithLocale(
      <DataTableFacetedFilter
        filter={{ label: "Status", options, multiple: false }}
        selected={[]}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Filter by Status" }));
    await user.click(await screen.findByRole("radio", { name: /Closed/ }));
    expect(onChange).toHaveBeenLastCalledWith(["closed"]);
    expect(screen.queryByRole("button", { name: "Clear filter" })).toBeNull();
    view.unmount();
    renderWithLocale(
      <DataTableFacetedFilter
        filter={{ label: "Status", options: [], multiple: true }}
        selected={[]}
        onChange={onChange}
      />,
      "bn",
    );
    await user.click(screen.getByRole("button", { name: "Status অনুযায়ী ফিল্টার" }));
    expect(await screen.findByText("কোনো বিকল্প নেই")).toBeTruthy();
  });

  it("shows a count when several values are selected", () => {
    renderWithLocale(
      <DataTableFacetedFilter
        filter={{ label: "Status", options, multiple: true }}
        selected={["open", "closed"]}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("2 selected").textContent).toBe("2");
  });
});
