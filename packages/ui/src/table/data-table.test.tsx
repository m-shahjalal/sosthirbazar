import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable } from "./data-table";
import { DataTablePagination } from "./data-table-pagination";
import { DataTableSkeleton } from "./data-table-skeleton";
import { DataTableViewOptions } from "./data-table-view-options";
import {
  baseQuery,
  Harness,
  type HarnessProps,
  makeRows,
  type Query,
  renderWithLocale,
} from "./test-harness";

afterEach(() => {
  cleanup();
});

function setup(
  props: Partial<Omit<HarnessProps, "children">> = {},
  table: { loading?: boolean; error?: boolean; onRetry?: () => void } = {},
) {
  const onQuery = vi.fn<(next: Query) => void>();
  renderWithLocale(
    <Harness onQuery={onQuery} {...props}>
      {(api) => (
        <DataTable api={api} label="Items" {...table}>
          <DataTableViewOptions table={api.table} />
          <DataTablePagination api={api} />
        </DataTable>
      )}
    </Harness>,
  );
  return { onQuery };
}

describe("DataTable semantics", () => {
  it("renders a real table with a caption, column headers and row headers", () => {
    setup();
    const table = screen.getByRole("table", { name: "Items" });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3);
    expect(within(table).getAllByRole("rowheader")).toHaveLength(10);
    expect(within(table).getByRole("rowheader", { name: "Name 1" })).toBeTruthy();
  });

  it("puts the table in a labelled, keyboard focusable scroll region", () => {
    setup();
    const region = screen.getByRole("region", { name: "Items (scrollable)" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.className).toContain("overflow-x-auto");
  });

  it("sets aria-sort on sortable headers", () => {
    setup({ initialQuery: { ...baseQuery, sort: [{ id: "name", desc: true }] } });
    expect(screen.getByRole("columnheader", { name: /Name/ }).getAttribute("aria-sort")).toBe(
      "descending",
    );
    expect(screen.getByRole("columnheader", { name: /Status/ }).getAttribute("aria-sort")).toBe(
      "none",
    );
    expect(
      screen
        .getByRole("columnheader", { name: "Select all rows on this page" })
        .getAttribute("aria-sort"),
    ).toBeNull();
  });

  it("marks the table busy while pending but keeps the rows", () => {
    setup({ pending: true });
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("true");
    expect(screen.getAllByRole("rowheader")).toHaveLength(10);
  });

  it("is not busy when idle", () => {
    setup();
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("false");
  });
});

describe("DataTable states", () => {
  it("shows skeleton rows with the same column slots and no data while loading", () => {
    setup({}, { loading: true });
    const table = screen.getByRole("table");
    expect(table.getAttribute("aria-busy")).toBe("true");
    const skeletonRows = table.querySelectorAll("[data-slot=data-table-skeleton-row]");
    expect(skeletonRows).toHaveLength(10);
    for (const row of skeletonRows) expect(row.children).toHaveLength(3);
    expect(screen.queryAllByRole("rowheader")).toHaveLength(0);
    expect(screen.getByText("Loading data")).toBeTruthy();
  });

  it("keeps hidden columns out of the skeleton too", async () => {
    setup({ initialHidden: ["status"] }, { loading: true });
    const row = screen.getByRole("table").querySelector("[data-slot=data-table-skeleton-row]");
    expect(row?.children).toHaveLength(2);
  });

  it("shows the empty state when there is no data and no filter", () => {
    setup({ all: [], total: 0 });
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
    expect(screen.queryByText("No results")).toBeNull();
  });

  it("shows a distinct no-results state with a reset when filters are active", async () => {
    const user = userEvent.setup();
    const { onQuery } = setup({
      all: [],
      total: 0,
      initialQuery: { ...baseQuery, filters: { status: ["open"] } },
    });
    expect(screen.getByText("No results")).toBeTruthy();
    expect(screen.queryByText("Nothing here yet")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, filters: {} });
  });

  it("shows an error state with a retry button", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    setup({}, { error: true, onRetry });
    expect(screen.getByRole("alert").textContent).toContain("Could not load data");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders the standalone skeleton with the given number of columns", () => {
    renderWithLocale(<DataTableSkeleton columnCount={4} rowCount={3} />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(4);
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });
});

describe("DataTable in both locales", () => {
  it("renders Bangla text and digits in the pagination", () => {
    renderWithLocale(<Harness>{(api) => <DataTablePagination api={api} />}</Harness>, "bn");
    expect(screen.getByText("পাতা ১ / ৩")).toBeTruthy();
    expect(screen.getByRole("button", { name: "পরের পাতা" })).toBeTruthy();
  });

  it("renders Latin digits in English", () => {
    renderWithLocale(<Harness>{(api) => <DataTablePagination api={api} />}</Harness>);
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
  });

  it("localizes the page size options", () => {
    renderWithLocale(<Harness>{(api) => <DataTablePagination api={api} />}</Harness>, "bn");
    expect(screen.getByRole("option", { name: "১০" })).toBeTruthy();
  });
});

describe("DataTable pagination", () => {
  it("moves between pages and disables the edges", async () => {
    const user = userEvent.setup();
    const { onQuery } = setup({ all: makeRows(25) });
    expect(screen.getByRole("button", { name: "First page" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Previous page" }).hasAttribute("disabled")).toBe(
      true,
    );
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, page: 2 });
    expect(screen.getByText("Page 2 of 3")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Last page" }));
    expect(screen.getByText("Page 3 of 3")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    await user.click(screen.getByRole("button", { name: "First page" }));
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
  });

  it("changing the page size resets the page to 1", async () => {
    const user = userEvent.setup();
    const { onQuery } = setup({ initialQuery: { ...baseQuery, page: 2 } });
    await user.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "20");
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, page: 1, pageSize: 20 });
  });

  it("clamps a page past the last page once not pending", () => {
    const { onQuery } = setup({ initialQuery: { ...baseQuery, page: 9 } });
    expect(onQuery).toHaveBeenCalledWith({ ...baseQuery, page: 3 });
  });

  it("does not clamp while a request is pending", () => {
    const { onQuery } = setup({ initialQuery: { ...baseQuery, page: 9 }, pending: true });
    expect(onQuery).not.toHaveBeenCalled();
  });
});

describe("DataTable sorting", () => {
  it("sorts on click, flips direction, then clears", async () => {
    const user = userEvent.setup();
    const { onQuery } = setup();
    const button = () => screen.getByRole("button", { name: /^Name/ });
    await user.click(button());
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, sort: [{ id: "name", desc: false }] });
    await user.click(button());
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, sort: [{ id: "name", desc: true }] });
    await user.click(button());
    expect(onQuery).toHaveBeenLastCalledWith({ ...baseQuery, sort: [] });
  });

  it("adds a second column with Shift and replaces without it", async () => {
    const user = userEvent.setup();
    const { onQuery } = setup();
    await user.click(screen.getByRole("button", { name: /^Name/ }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("button", { name: /^Status/ }));
    await user.keyboard("{/Shift}");
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      sort: [
        { id: "name", desc: false },
        { id: "status", desc: false },
      ],
    });
    await user.click(screen.getByRole("button", { name: /^Status/ }));
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      sort: [{ id: "status", desc: true }],
    });
  });

  it("resets the page to 1 when sorting", async () => {
    const user = userEvent.setup();
    const { onQuery } = setup({ initialQuery: { ...baseQuery, page: 2 } });
    await user.click(screen.getByRole("button", { name: /^Name/ }));
    expect(onQuery).toHaveBeenLastCalledWith({
      ...baseQuery,
      page: 1,
      sort: [{ id: "name", desc: false }],
    });
  });
});

describe("DataTable selection", () => {
  it("keeps the selection across pages and counts it", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    const rows = screen.getAllByRole("checkbox", { name: "Select row" });
    expect(rows.every((box) => box.getAttribute("aria-checked") === "false")).toBe(true);
    await user.click(rows[1] as HTMLElement);
    expect(screen.getByText("2 of 25 selected")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    expect(
      screen.getAllByRole("checkbox", { name: "Select row" })[0]?.getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("selects every row on the page from the header and shows it as mixed when partial", async () => {
    const user = userEvent.setup();
    setup();
    const all = screen.getByRole("checkbox", { name: "Select all rows on this page" });
    await user.click(all);
    expect(screen.getByText("10 of 25 selected")).toBeTruthy();
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement);
    expect(all.getAttribute("aria-checked")).toBe("mixed");
  });

  it("clears the selection with Escape", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement);
    expect(screen.getByText("1 of 25 selected")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByText("0 of 25 selected")).toBeTruthy();
  });
});

describe("DataTable column visibility", () => {
  it("hides and shows a column from the view options", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(await screen.findByRole("checkbox", { name: "Status" }));
    expect(screen.queryByRole("columnheader", { name: /Status/ })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Status" }));
    expect(screen.getByRole("columnheader", { name: /Status/ })).toBeTruthy();
  });

  it("starts with initialHidden columns hidden", () => {
    setup({ initialHidden: ["status"] });
    expect(screen.queryByRole("columnheader", { name: /Status/ })).toBeNull();
  });

  it("does not list the select column in the view options", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "View" }));
    await screen.findByRole("checkbox", { name: "Name" });
    expect(screen.queryByRole("checkbox", { name: "select" })).toBeNull();
  });
});
