import { cleanup, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { SortableList } from "./sortable-list";
import { SortableTree, type TreeAdapter } from "./sortable-tree";

afterEach(() => cleanup());

interface Item {
  id: string;
  name: string;
}
const rows: Item[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Beta" },
  { id: "c", name: "Gamma" },
];

function ListHarness({ onChange }: { onChange?: (items: Item[]) => void }) {
  const [items, setItems] = useState(rows);
  return (
    <SortableList
      items={items}
      getId={(item) => item.id}
      getLabel={(item) => item.name}
      label="Things"
      onChange={(next) => {
        setItems(next);
        onChange?.(next);
      }}
      renderItem={(item, state) => (
        <div>
          {state.handle}
          <span>{item.name}</span>
          <button type="button" onClick={state.moveDown} disabled={!state.canMoveDown}>
            down {item.name}
          </button>
        </div>
      )}
    />
  );
}

const names = () => screen.getAllByRole("listitem").map((li) => within(li).getByText(/^(Alpha|Beta|Gamma)$/).textContent);

describe("SortableList", () => {
  it("renders every item with a labelled handle in a named list", () => {
    renderUi(<ListHarness />);
    expect(screen.getByRole("list", { name: "Things" })).toBeTruthy();
    expect(names()).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(screen.getByRole("button", { name: "Drag to reorder Beta" })).toBeTruthy();
  });

  it("reorders with Alt+Arrow on the handle and keeps focus on it", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(<ListHarness onChange={onChange} />);
    const handle = screen.getByRole("button", { name: "Drag to reorder Alpha" });
    handle.focus();
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(names()).toEqual(["Beta", "Alpha", "Gamma"]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Drag to reorder Alpha" }));
    await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(names()).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("does nothing at the ends", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(<ListHarness onChange={onChange} />);
    screen.getByRole("button", { name: "Drag to reorder Alpha" }).focus();
    await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("offers move buttons through the render state and disables them at the end", async () => {
    const { user } = renderUi(<ListHarness />);
    expect((screen.getByRole("button", { name: "down Gamma" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "down Alpha" }));
    expect(names()).toEqual(["Beta", "Alpha", "Gamma"]);
  });

  it("describes the keyboard use to screen readers and speaks Bangla", () => {
    renderUi(<ListHarness />, "bn");
    expect(screen.getByRole("button", { name: "Alpha সাজাতে টেনে আনুন" })).toBeTruthy();
  });

  it("disables the handles", () => {
    renderUi(
      <SortableList items={rows} getId={(i) => i.id} getLabel={(i) => i.name} onChange={() => {}} disabled renderItem={(item, s) => <div>{s.handle}{item.name}</div>} />,
    );
    expect((screen.getByRole("button", { name: "Drag to reorder Alpha" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

interface Node {
  id: string;
  name: string;
  children: Node[];
}
const adapter: TreeAdapter<Node> = { id: (n) => n.id, children: (n) => n.children, withChildren: (n, children) => ({ ...n, children }) };
const node = (id: string, ...children: Node[]): Node => ({ id, name: id.toUpperCase(), children });

function TreeHarness({ initial, onRefuse, maxDepth }: { initial: Node[]; onRefuse?: (n: Node) => void; maxDepth?: number }) {
  const [items, setItems] = useState(initial);
  return (
    <SortableTree
      items={items}
      adapter={adapter}
      getLabel={(n) => n.name}
      onChange={setItems}
      {...(onRefuse ? { onRefuse } : {})}
      {...(maxDepth ? { maxDepth } : {})}
      renderItem={(n, state) => (
        <div>
          {state.handle}
          <span>{n.name}</span>
          <button type="button" onClick={state.indent} disabled={!state.canIndent}>
            indent {n.name}
          </button>
          <button type="button" onClick={state.outdent} disabled={!state.canOutdent}>
            outdent {n.name}
          </button>
        </div>
      )}
    />
  );
}

const levels = () => screen.getAllByRole("listitem").map((li) => `${within(li).getByText(/^[A-Z0-9]+$/).textContent}:${li.getAttribute("aria-level")}`);

describe("SortableTree", () => {
  it("renders the nested items in order with their level", () => {
    renderUi(<TreeHarness initial={[node("a", node("a1", node("a11"))), node("b")]} />);
    expect(levels()).toEqual(["A:1", "A1:2", "A11:3", "B:1"]);
  });

  it("indents and outdents with Alt+Arrow Right and Left", async () => {
    const { user } = renderUi(<TreeHarness initial={[node("a"), node("b")]} />);
    screen.getByRole("button", { name: "Drag to reorder B" }).focus();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(levels()).toEqual(["A:1", "B:2"]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Drag to reorder B" }));
    await user.keyboard("{Alt>}{ArrowLeft}{/Alt}");
    expect(levels()).toEqual(["A:1", "B:1"]);
  });

  it("disables indent for the first item and outdent for top level items", () => {
    renderUi(<TreeHarness initial={[node("a"), node("b", node("b1"))]} />);
    expect((screen.getByRole("button", { name: "indent A" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "outdent A" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "outdent B1" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("refuses a fourth level and reports it", async () => {
    const onRefuse = vi.fn();
    const { user } = renderUi(<TreeHarness initial={[node("a", node("a1", node("a11")), node("a2"), node("a3"))]} onRefuse={onRefuse} />);
    // a3 is the third child of a; indenting it under a2 is level 3 (fine); a deeper one is not possible.
    screen.getByRole("button", { name: "Drag to reorder A2" }).focus();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(levels()).toEqual(["A:1", "A1:2", "A11:3", "A2:3", "A3:2"]);
    screen.getByRole("button", { name: "Drag to reorder A3" }).focus();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    // A3 under A2 (level 3) is allowed too; the tree never exceeds level 3.
    expect(Math.max(...levels().map((l) => Number(l.split(":")[1])))).toBe(3);
    screen.getByRole("button", { name: "Drag to reorder A3" }).focus();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(onRefuse).toHaveBeenCalled();
    expect(Math.max(...levels().map((l) => Number(l.split(":")[1])))).toBe(3);
  });

  it("moves among siblings with Alt+Arrow Up and Down", async () => {
    const { user } = renderUi(<TreeHarness initial={[node("a"), node("b"), node("c")]} />);
    screen.getByRole("button", { name: "Drag to reorder C" }).focus();
    await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(levels()).toEqual(["A:1", "C:1", "B:1"]);
  });
});
