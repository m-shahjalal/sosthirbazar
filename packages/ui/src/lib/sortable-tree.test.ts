import { describe, expect, it } from "vitest";
import {
  descendantIds,
  flatten,
  height,
  indentNode,
  moveNode,
  outdentNode,
  project,
  shiftNode,
  type TreeAdapter,
} from "./sortable-tree";

interface N {
  id: string;
  children: N[];
}
const adapter: TreeAdapter<N> = {
  id: (n) => n.id,
  children: (n) => n.children,
  withChildren: (n, children) => ({ ...n, children }),
};
const n = (id: string, ...children: N[]): N => ({ id, children });
const shape = (items: readonly N[]): unknown => items.map((i) => (i.children.length ? { [i.id]: shape(i.children) } : i.id));

const tree = () => [n("a", n("a1", n("a11")), n("a2")), n("b"), n("c", n("c1"))];

describe("sortable tree operations", () => {
  it("flattens with depth, parent and index", () => {
    const flat = flatten(tree(), adapter);
    expect(flat.map((f) => [f.id, f.depth, f.parentId, f.index])).toEqual([
      ["a", 0, null, 0],
      ["a1", 1, "a", 0],
      ["a11", 2, "a1", 0],
      ["a2", 1, "a", 1],
      ["b", 0, null, 1],
      ["c", 0, null, 2],
      ["c1", 1, "c", 0],
    ]);
  });

  it("measures subtree height and descendants", () => {
    const [a, b] = tree();
    expect(height(a as N, adapter)).toBe(3);
    expect(height(b as N, adapter)).toBe(1);
    expect(descendantIds(a as N, adapter)).toEqual(["a1", "a11", "a2"]);
  });

  it("moves an item with its subtree and refuses depth 4 and cycles", () => {
    expect(shape(moveNode(tree(), "b", "a2", 0, adapter, 3) as N[])).toEqual([{ a: [{ a1: ["a11"] }, { a2: ["b"] }] }, { c: ["c1"] }]);
    // b under a11 would be level 4.
    expect(moveNode(tree(), "b", "a11", 0, adapter, 3)).toBeNull();
    // c (2 levels) under a1 (level 2) gives level 4 for c1.
    expect(moveNode(tree(), "c", "a1", 0, adapter, 3)).toBeNull();
    // a under its own descendant or itself.
    expect(moveNode(tree(), "a", "a2", 0, adapter, 3)).toBeNull();
    expect(moveNode(tree(), "a", "a", 0, adapter, 3)).toBeNull();
    // a (3 levels) under anything is too deep.
    expect(moveNode(tree(), "a", "b", 0, adapter, 3)).toBeNull();
    expect(moveNode(tree(), "nope", null, 0, adapter, 3)).toBeNull();
  });

  it("allows depth 4 when maxDepth is 4", () => {
    expect(moveNode(tree(), "b", "a11", 0, adapter, 4)).not.toBeNull();
  });

  it("indents under the previous sibling and refuses the first item", () => {
    expect(shape(indentNode(tree(), "b", adapter, 3) as N[])).toEqual([{ a: [{ a1: ["a11"] }, "a2", "b"] }, { c: ["c1"] }]);
    expect(indentNode(tree(), "a", adapter, 3)).toBeNull();
    expect(indentNode(tree(), "a1", adapter, 3)).toBeNull();
    // c goes under b as its last child: b > c > c1 is level 3, allowed.
    expect(shape(indentNode(tree(), "c", adapter, 3) as N[])).toEqual([{ a: [{ a1: ["a11"] }, "a2"] }, { b: [{ c: ["c1"] }] }]);
    // a2 under a1 (which has a11): a2 becomes level 3, allowed.
    expect(shape(indentNode(tree(), "a2", adapter, 3) as N[])).toEqual([{ a: [{ a1: ["a11", "a2"] }] }, "b", { c: ["c1"] }]);
  });

  it("outdents to the position after the parent", () => {
    expect(shape(outdentNode(tree(), "a2", adapter, 3) as N[])).toEqual([{ a: [{ a1: ["a11"] }] }, "a2", "b", { c: ["c1"] }]);
    expect(shape(outdentNode(tree(), "a11", adapter, 3) as N[])).toEqual([{ a: ["a1", "a11", "a2"] }, "b", { c: ["c1"] }]);
    expect(outdentNode(tree(), "a", adapter, 3)).toBeNull();
  });

  it("shifts among siblings and stops at the ends", () => {
    expect(shape(shiftNode(tree(), "b", -1, adapter, 3) as N[])).toEqual(["b", { a: [{ a1: ["a11"] }, "a2"] }, { c: ["c1"] }]);
    expect(shape(shiftNode(tree(), "b", 1, adapter, 3) as N[])).toEqual([{ a: [{ a1: ["a11"] }, "a2"] }, { c: ["c1"] }, "b"]);
    expect(shiftNode(tree(), "a", -1, adapter, 3)).toBeNull();
    expect(shiftNode(tree(), "c", 1, adapter, 3)).toBeNull();
    expect(shape(shiftNode(tree(), "a2", -1, adapter, 3) as N[])).toEqual([{ a: ["a2", { a1: ["a11"] }] }, "b", { c: ["c1"] }]);
  });

  it("does not mutate its input", () => {
    const input = tree();
    const copy = JSON.stringify(input);
    moveNode(input, "b", "a2", 0, adapter, 3);
    indentNode(input, "c", adapter, 3);
    outdentNode(input, "a2", adapter, 3);
    expect(JSON.stringify(input)).toBe(copy);
  });
});

describe("drop projection", () => {
  // The list as rendered while dragging: nothing is hidden for a leaf.
  const flat = () => flatten(tree(), adapter);
  const W = 28;

  it("puts an item at the top with nothing above it", () => {
    expect(project(flat(), "b", "a", 0, W, 1, 3)).toEqual({ depth: 0, parentId: null, index: 0 });
    expect(project(flat(), "b", "a", 4 * W, W, 1, 3)).toEqual({ depth: 0, parentId: null, index: 0 });
  });

  it("cannot split a parent from its children: the row below sets the minimum depth", () => {
    // b dropped between a11 and a2 must stay inside a (depth 1 at least).
    expect(project(flat(), "b", "a2", 0, W, 1, 3)).toEqual({ depth: 1, parentId: "a", index: 1 });
  });

  it("follows a drag to the right, up to one level deeper than the row above", () => {
    expect(project(flat(), "b", "a2", W, W, 1, 3)?.depth).toBe(1);
    expect(project(flat(), "b", "a2", 2 * W, W, 1, 3)).toEqual({ depth: 2, parentId: "a1", index: 1 });
    // Never beyond maxDepth for the subtree: a leaf at most depth 2.
    expect(project(flat(), "b", "a2", 5 * W, W, 1, 3)?.depth).toBe(2);
    // One level deeper than a leaf above makes the leaf its parent.
    expect(project(flat(), "b", "c", 0, W, 1, 3)).toEqual({ depth: 1, parentId: "c", index: 0 });
  });

  it("limits a dragged subtree by its height", () => {
    // c has height 2: at most depth 1 (levels 2 and 3), whatever the sideways drag.
    const result = project(flat(), "c", "a2", 5 * W, W, 2, 3);
    expect(result?.depth).toBe(1);
    expect(result?.parentId).toBe("a");
  });

  it("follows a drag to the left down to the depth the next row needs", () => {
    // a2 left in place and dragged left: it may come out to depth 0 only when the row below is depth 0 (b).
    expect(project(flat(), "a2", "a2", -3 * W, W, 1, 3)).toEqual({ depth: 0, parentId: null, index: 1 });
  });

  it("returns null for unknown rows", () => {
    expect(project(flat(), "zzz", "a", 0, W, 1, 3)).toBeNull();
    expect(project(flat(), "b", "zzz", 0, W, 1, 3)).toBeNull();
  });
});
