import { useTranslations } from "@bagdad/i18n";
import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";

export interface SortableItemState {
  /** Zero based position in the list. */
  index: number;
  isDragging: boolean;
  /** The drag handle button. Put it where the row should be grabbed. */
  handle: React.ReactNode;
  canMoveUp: boolean;
  canMoveDown: boolean;
  moveUp: () => void;
  moveDown: () => void;
}

export interface SortableListProps<T> {
  items: readonly T[];
  getId: (item: T) => string;
  /** The item's name, used in the handle label and the screen reader announcements. */
  getLabel: (item: T) => string;
  onChange: (items: T[]) => void;
  renderItem: (item: T, state: SortableItemState) => React.ReactNode;
  /** Accessible name of the list. */
  label?: string;
  disabled?: boolean;
  className?: string;
  itemClassName?: string;
}

/** The shared drag handle: a button with a grip icon, labelled with the item's name. */
export const SortableHandle = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<"button"> & { name: string; itemId: string }
>(function SortableHandle({ name, itemId, className, ...props }, ref) {
  const t = useTranslations("ui.sortable");
  return (
    <button
      ref={ref}
      type="button"
      data-slot="sortable-handle"
      data-sortable-handle={itemId}
      aria-label={t("handle", { name })}
      className={cn(
        "inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <GripVerticalIcon className="size-4" aria-hidden="true" />
    </button>
  );
});

/** Sensors shared by the list and the tree: mouse and touch (with a short press so scrolling still works) and the keyboard. */
export function useSortableSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

/** After a keyboard change the moved row is re-mounted by the browser; put the focus back on its handle. */
export function useRestoreHandleFocus(trigger: unknown) {
  const pending = React.useRef<string | null>(null);
  React.useEffect(() => {
    const id = pending.current;
    if (!id) return;
    pending.current = null;
    const handle = Array.from(document.querySelectorAll<HTMLElement>("[data-sortable-handle]")).find(
      (node) => node.dataset.sortableHandle === id,
    );
    handle?.focus();
  }, [trigger]);
  return (id: string) => {
    pending.current = id;
  };
}

function Row<T>({
  item,
  index,
  total,
  id,
  name,
  disabled,
  className,
  onShift,
  render,
}: {
  item: T;
  index: number;
  total: number;
  id: string;
  name: string;
  disabled: boolean;
  className: string | undefined;
  onShift: (id: string, offset: -1 | 1) => void;
  render: SortableListProps<T>["renderItem"];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  const handle = (
    <SortableHandle
      ref={setActivatorNodeRef}
      name={name}
      itemId={id}
      disabled={disabled}
      {...attributes}
      {...listeners}
      onKeyDown={(event) => {
        if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
          event.preventDefault();
          event.stopPropagation();
          onShift(id, event.key === "ArrowUp" ? -1 : 1);
          return;
        }
        listeners?.onKeyDown?.(event);
      }}
    />
  );
  return (
    <li
      ref={setNodeRef}
      data-slot="sortable-item"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative list-none", isDragging && "z-10 opacity-80 shadow-md", className)}
    >
      {render(item, {
        index,
        isDragging,
        handle,
        canMoveUp: index > 0,
        canMoveDown: index < total - 1,
        moveUp: () => onShift(id, -1),
        moveDown: () => onShift(id, 1),
      })}
    </li>
  );
}

/**
 * A vertical list the user can reorder with the mouse, a touch (press and drag the handle) or the keyboard
 * (Space to pick up, arrows to move, Space to drop; or Alt+Up and Alt+Down on the handle). The caller owns the order:
 * `onChange` receives the new array and the list renders whatever `items` it is given.
 */
export function SortableList<T>({
  items,
  getId,
  getLabel,
  onChange,
  renderItem,
  label,
  disabled = false,
  className,
  itemClassName,
}: SortableListProps<T>) {
  const t = useTranslations("ui.sortable");
  const sensors = useSortableSensors();
  const contextId = React.useId();
  const ids = items.map(getId);
  const focusAfter = useRestoreHandleFocus(items);

  const nameOf = (id: unknown) => {
    const item = items.find((candidate) => getId(candidate) === id);
    return item ? getLabel(item) : String(id);
  };
  const info = (activeId: unknown, overId: unknown) => ({
    name: nameOf(activeId),
    position: Math.max(ids.indexOf(String(overId ?? activeId)), 0) + 1,
    total: ids.length,
  });
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("pickedUp", info(active.id, active.id)),
    onDragOver: ({ active, over }) => t("movedTo", { ...info(active.id, over?.id), level: 1 }),
    onDragEnd: ({ active, over }) => t("dropped", { ...info(active.id, over?.id), level: 1 }),
    onDragCancel: ({ active }) => t("cancelled", info(active.id, active.id)),
  };

  function shift(id: string, offset: -1 | 1) {
    const from = ids.indexOf(id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= items.length) return;
    focusAfter(id);
    onChange(arrayMove([...items], from, to));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onChange(arrayMove([...items], from, to));
  }

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t("keyboardHint") } }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        <ul data-slot="sortable-list" aria-label={label ?? t("list")} className={cn("m-0 grid list-none gap-2 p-0", className)}>
          {items.map((item, index) => (
            <Row
              key={getId(item)}
              item={item}
              id={getId(item)}
              name={getLabel(item)}
              index={index}
              total={items.length}
              disabled={disabled}
              className={itemClassName}
              onShift={shift}
              render={renderItem}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
