import { useTranslations } from "@bagdad/i18n";
import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import * as React from "react";
import { cn } from "../lib/cn";
import {
  descendantIds,
  type FlatNode,
  findNode,
  flatten,
  height,
  indentNode,
  moveNode,
  outdentNode,
  type Projection,
  project,
  shiftNode,
  type TreeAdapter,
} from "../lib/sortable-tree";
import { SortableHandle, useRestoreHandleFocus, useSortableSensors } from "./sortable-list";

export type { TreeAdapter } from "../lib/sortable-tree";

export interface SortableTreeItemState {
  /** 0 for a top level item. While dragging, the depth the item would land at. */
  depth: number;
  index: number;
  isDragging: boolean;
  handle: React.ReactNode;
  canIndent: boolean;
  canOutdent: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  indent: () => void;
  outdent: () => void;
  moveUp: () => void;
  moveDown: () => void;
}

export interface SortableTreeProps<T> {
  /** The top level items; each one carries its own children (see `adapter`). */
  items: readonly T[];
  adapter: TreeAdapter<T>;
  getLabel: (item: T) => string;
  onChange: (items: T[]) => void;
  renderItem: (item: T, state: SortableTreeItemState) => React.ReactNode;
  /** Levels allowed, 3 by default. A move that would exceed it is refused (`onRefuse`). */
  maxDepth?: number;
  /** Pixels of sideways drag per level. */
  indentationWidth?: number;
  /** Called with the item's name when a drag or an indent was refused because of `maxDepth`. */
  onRefuse?: (item: T) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

function Row<T>({
  node,
  depth,
  indentationWidth,
  disabled,
  name,
  state,
  render,
}: {
  node: FlatNode<T>;
  depth: number;
  indentationWidth: number;
  disabled: boolean;
  name: string;
  state: Pick<SortableTreeItemState, "canIndent" | "canOutdent" | "canMoveUp" | "canMoveDown" | "indent" | "outdent" | "moveUp" | "moveDown">;
  render: SortableTreeProps<T>["renderItem"];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: node.id,
    disabled,
  });
  const handle = (
    <SortableHandle
      ref={setActivatorNodeRef}
      name={name}
      itemId={node.id}
      disabled={disabled}
      {...attributes}
      {...listeners}
      onKeyDown={(event) => {
        if (event.altKey) {
          const action: (() => void) | null =
            event.key === "ArrowUp"
              ? state.moveUp
              : event.key === "ArrowDown"
                ? state.moveDown
                : event.key === "ArrowRight"
                  ? state.indent
                  : event.key === "ArrowLeft"
                    ? state.outdent
                    : null;
          if (action) {
            event.preventDefault();
            event.stopPropagation();
            action();
            return;
          }
        }
        listeners?.onKeyDown?.(event);
      }}
    />
  );
  return (
    <li
      ref={setNodeRef}
      data-slot="sortable-tree-item"
      data-depth={depth}
      data-dragging={isDragging || undefined}
      aria-level={depth + 1}
      style={{ transform: CSS.Translate.toString(transform), transition, marginInlineStart: depth * indentationWidth }}
      className={cn("relative list-none", isDragging && "z-10 opacity-80 shadow-md")}
    >
      {render(node.item, { depth, index: node.index, isDragging, handle, ...state })}
    </li>
  );
}

/**
 * A nested list the user can reorder and re-parent, at most `maxDepth` levels deep (3 by default).
 * Pointer and touch: drag the handle, sideways movement changes the level. Keyboard: Space to pick up and the arrows to
 * move, or Alt+Arrows on the handle (up and down within a level, right to indent under the item above, left to outdent).
 * The caller owns the data: `onChange` receives the new tree.
 */
export function SortableTree<T>({
  items,
  adapter,
  getLabel,
  onChange,
  renderItem,
  maxDepth = 3,
  indentationWidth = 28,
  onRefuse,
  label,
  disabled = false,
  className,
}: SortableTreeProps<T>) {
  const t = useTranslations("ui.sortable");
  const sensors = useSortableSensors();
  const contextId = React.useId();
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [overId, setOverId] = React.useState<string | null>(null);
  const [offsetX, setOffsetX] = React.useState(0);
  const focusAfter = useRestoreHandleFocus(items);

  const all = React.useMemo(() => flatten(items, adapter), [items, adapter]);
  const active = activeId ? all.find((node) => node.id === activeId) : undefined;
  // While dragging, the item's subtree travels with it and is not a drop target.
  const flat = React.useMemo(() => {
    if (!active) return all;
    const hidden = new Set(descendantIds(active.item, adapter));
    return all.filter((node) => !hidden.has(node.id));
  }, [all, active, adapter]);

  const subtreeHeight = active ? height(active.item, adapter) : 1;
  const projection: Projection | null =
    active && overId ? project(flat, active.id, overId, offsetX, indentationWidth, subtreeHeight, maxDepth) : null;

  const nameOf = (id: unknown) => {
    const node = all.find((candidate) => candidate.id === id);
    return node ? getLabel(node.item) : String(id);
  };
  const place = (id: unknown) => {
    const position = flat.findIndex((node) => node.id === id);
    return { position: Math.max(position, 0) + 1, total: flat.length };
  };
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => t("pickedUp", { name: nameOf(a.id), ...place(a.id) }),
    onDragOver: ({ active: a, over }) => t("movedTo", { name: nameOf(a.id), ...place(over?.id ?? a.id), level: (projection?.depth ?? 0) + 1 }),
    onDragEnd: ({ active: a, over }) => t("dropped", { name: nameOf(a.id), ...place(over?.id ?? a.id), level: (projection?.depth ?? 0) + 1 }),
    onDragCancel: ({ active: a }) => t("cancelled", { name: nameOf(a.id), ...place(a.id) }),
  };

  function reset() {
    setActiveId(null);
    setOverId(null);
    setOffsetX(0);
  }

  function refuse(id: string) {
    const node = all.find((candidate) => candidate.id === id);
    if (node) onRefuse?.(node.item);
  }

  function apply(id: string, next: T[] | null) {
    if (!next) {
      refuse(id);
      return;
    }
    focusAfter(id);
    onChange(next);
  }

  function onDragStart({ active: a }: DragStartEvent) {
    setActiveId(String(a.id));
    setOverId(String(a.id));
  }
  function onDragMove({ delta }: DragMoveEvent) {
    setOffsetX(delta.x);
  }
  function onDragOver({ over }: DragOverEvent) {
    setOverId(over ? String(over.id) : null);
  }
  function onDragEnd({ active: a, over }: DragEndEvent) {
    const id = String(a.id);
    const target = projection;
    reset();
    if (!over || !target) return;
    const current = findNode(items, id, adapter);
    if (current && current.parentId === target.parentId && current.index === target.index) return;
    // A drop that the depth cap or the row below makes impossible is refused, never silently changed.
    const next = moveNode(items, id, target.parentId, target.index, adapter, maxDepth);
    if (!next) {
      refuse(id);
      return;
    }
    onChange(next);
  }

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: { draggable: `${t("keyboardHint")} ${t("treeHint")}` } }}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={reset}
    >
      <SortableContext items={flat.map((node) => node.id)} strategy={verticalListSortingStrategy} disabled={disabled}>
        <ul data-slot="sortable-tree" aria-label={label ?? t("tree")} className={cn("m-0 grid list-none gap-2 p-0", className)}>
          {flat.map((node) => {
            const siblings = flat.filter((other) => other.parentId === node.parentId);
            const position = siblings.findIndex((other) => other.id === node.id);
            const shown = node.id === activeId && projection ? projection.depth : node.depth;
            return (
              <Row
                key={node.id}
                node={node}
                depth={shown}
                indentationWidth={indentationWidth}
                disabled={disabled}
                name={getLabel(node.item)}
                render={renderItem}
                state={{
                  canIndent: indentNode(items, node.id, adapter, maxDepth) !== null,
                  canOutdent: node.parentId !== null,
                  canMoveUp: position > 0,
                  canMoveDown: position < siblings.length - 1,
                  indent: () => apply(node.id, indentNode(items, node.id, adapter, maxDepth)),
                  outdent: () => apply(node.id, outdentNode(items, node.id, adapter, maxDepth)),
                  moveUp: () => apply(node.id, shiftNode(items, node.id, -1, adapter, maxDepth)),
                  moveDown: () => apply(node.id, shiftNode(items, node.id, 1, adapter, maxDepth)),
                }}
              />
            );
          })}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
