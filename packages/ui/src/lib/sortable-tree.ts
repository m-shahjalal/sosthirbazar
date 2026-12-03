/**
 * Pure operations on a nested list (a tree of at most `maxDepth` levels) for the sortable tree: flatten, move,
 * indent, outdent and the drop projection of a drag. The caller's items are plain objects; an adapter says where the
 * id and the children are, so menus, categories and anything else can use it. Nothing here mutates its input.
 */

export interface TreeAdapter<T> {
  id: (item: T) => string;
  children: (item: T) => readonly T[];
  withChildren: (item: T, children: T[]) => T;
}

export interface FlatNode<T> {
  id: string;
  parentId: string | null;
  /** 0 for a top level item. */
  depth: number;
  /** Index among its siblings. */
  index: number;
  item: T;
}

export function flatten<T>(items: readonly T[], adapter: TreeAdapter<T>, parentId: string | null = null, depth = 0): FlatNode<T>[] {
  return items.flatMap((item, index) => [
    { id: adapter.id(item), parentId, depth, index, item },
    ...flatten(adapter.children(item), adapter, adapter.id(item), depth + 1),
  ]);
}

/** Levels of the subtree rooted at the item: 1 for a leaf. */
export function height<T>(item: T, adapter: TreeAdapter<T>): number {
  const children = adapter.children(item);
  return children.length === 0 ? 1 : 1 + Math.max(...children.map((child) => height(child, adapter)));
}

export function findNode<T>(items: readonly T[], id: string, adapter: TreeAdapter<T>): FlatNode<T> | undefined {
  return flatten(items, adapter).find((node) => node.id === id);
}

/** Ids of the item's descendants (not the item itself). */
export function descendantIds<T>(item: T, adapter: TreeAdapter<T>): string[] {
  return adapter.children(item).flatMap((child) => [adapter.id(child), ...descendantIds(child, adapter)]);
}

function remove<T>(items: readonly T[], id: string, adapter: TreeAdapter<T>): { items: T[]; removed: T | undefined } {
  let removed: T | undefined;
  const next: T[] = [];
  for (const item of items) {
    if (adapter.id(item) === id) {
      removed = item;
      continue;
    }
    const inner = remove(adapter.children(item), id, adapter);
    if (inner.removed) {
      removed = inner.removed;
      next.push(adapter.withChildren(item, inner.items));
    } else {
      next.push(item);
    }
  }
  return { items: next, removed };
}

function insert<T>(items: readonly T[], parentId: string | null, index: number, node: T, adapter: TreeAdapter<T>): T[] {
  if (parentId === null) {
    const next = [...items];
    next.splice(Math.max(0, Math.min(index, next.length)), 0, node);
    return next;
  }
  return items.map((item) =>
    adapter.id(item) === parentId
      ? adapter.withChildren(item, insert(adapter.children(item), null, index, node, adapter))
      : adapter.withChildren(item, insert(adapter.children(item), parentId, index, node, adapter)),
  );
}

/**
 * Moves the item (with its subtree) under `parentId` at `index` among that parent's other children.
 * Returns null when the move is not allowed: the target is inside the moved subtree, or a node would go deeper than `maxDepth`.
 */
export function moveNode<T>(items: readonly T[], id: string, parentId: string | null, index: number, adapter: TreeAdapter<T>, maxDepth: number): T[] | null {
  const node = findNode(items, id, adapter);
  if (!node) return null;
  if (parentId !== null && (parentId === id || descendantIds(node.item, adapter).includes(parentId))) return null;
  const parentDepth = parentId === null ? -1 : (findNode(items, parentId, adapter)?.depth ?? -1);
  if (parentId !== null && !findNode(items, parentId, adapter)) return null;
  if (parentDepth + 1 + height(node.item, adapter) > maxDepth) return null;
  const { items: without, removed } = remove(items, id, adapter);
  if (!removed) return null;
  return insert(without, parentId, index, removed, adapter);
}

/** Makes the item the last child of its previous sibling. Null when it has none or the result would be too deep. */
export function indentNode<T>(items: readonly T[], id: string, adapter: TreeAdapter<T>, maxDepth: number): T[] | null {
  const node = findNode(items, id, adapter);
  if (!node || node.index === 0) return null;
  const siblings = node.parentId === null ? items : adapter.children(findNode(items, node.parentId, adapter)?.item as T);
  const previous = siblings[node.index - 1];
  if (!previous) return null;
  return moveNode(items, id, adapter.id(previous), adapter.children(previous).length, adapter, maxDepth);
}

/** Makes the item the next sibling of its parent. Null for a top level item. */
export function outdentNode<T>(items: readonly T[], id: string, adapter: TreeAdapter<T>, maxDepth: number): T[] | null {
  const node = findNode(items, id, adapter);
  if (!node || node.parentId === null) return null;
  const parent = findNode(items, node.parentId, adapter);
  if (!parent) return null;
  // Items after the moved one follow the previous sibling rule of the list, so they stay where they are.
  return moveNode(items, id, parent.parentId, parent.index + 1, adapter, maxDepth);
}

/** Moves the item one place up (-1) or down (+1) among its siblings. Null at the ends. */
export function shiftNode<T>(items: readonly T[], id: string, offset: -1 | 1, adapter: TreeAdapter<T>, maxDepth: number): T[] | null {
  const node = findNode(items, id, adapter);
  if (!node) return null;
  const siblings = node.parentId === null ? items : adapter.children(findNode(items, node.parentId, adapter)?.item as T);
  const target = node.index + offset;
  if (target < 0 || target >= siblings.length) return null;
  return moveNode(items, id, node.parentId, target, adapter, maxDepth);
}

export interface Projection {
  depth: number;
  parentId: string | null;
  /** Index among the new parent's other children. */
  index: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Where a dragged item lands. `flat` is the list as rendered during the drag (the dragged item's descendants are not in it),
 * `activeId` the dragged item, `overId` the row it is over and `offsetX` how far it was dragged sideways.
 * The depth follows the sideways offset but stays between what the row above allows (one deeper than it) and what the
 * row below needs (its own depth), and never beyond `maxDepth` for the dragged subtree.
 */
export function project<T>(flat: readonly FlatNode<T>[], activeId: string, overId: string, offsetX: number, indentationWidth: number, subtreeHeight: number, maxDepth: number): Projection | null {
  const overIndex = flat.findIndex((node) => node.id === overId);
  const activeIndex = flat.findIndex((node) => node.id === activeId);
  const active = flat[activeIndex];
  if (!active || overIndex < 0) return null;
  const moved = [...flat];
  moved.splice(activeIndex, 1);
  moved.splice(overIndex, 0, active);
  const previous = moved[overIndex - 1];
  const next = moved[overIndex + 1];
  const wanted = active.depth + Math.round(offsetX / indentationWidth);
  const maxAllowed = Math.min(previous ? previous.depth + 1 : 0, maxDepth - subtreeHeight);
  const minAllowed = Math.min(next ? next.depth : 0, maxAllowed);
  const depth = clamp(wanted, minAllowed, Math.max(maxAllowed, 0));
  let parentId: string | null = null;
  if (depth > 0 && previous) {
    if (depth === previous.depth + 1) parentId = previous.id;
    else if (depth === previous.depth) parentId = previous.parentId;
    else parentId = [...moved.slice(0, overIndex)].reverse().find((node) => node.depth === depth)?.parentId ?? null;
  }
  const index = moved.slice(0, overIndex).filter((node) => node.parentId === parentId && node.depth === depth).length;
  return { depth, parentId, index };
}
