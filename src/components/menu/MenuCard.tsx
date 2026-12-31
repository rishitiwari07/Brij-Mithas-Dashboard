"use client";

import { GripVertical, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { MenuItem } from "@/types/items";

export type { MenuItem };

interface MenuCardProps {
  menu: MenuItem;
  /** Omitted for a `view`-only member: no edit / delete entry. */
  onEdit?: (menu: MenuItem) => void;
  onDelete?: (id: string) => void;
  /** False renders a plain card — the page does not wrap it in a DndContext. */
  draggable?: boolean;
  /** Bulk-select mode: leading checkbox, no action menu. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}

/** Title, item count, banner indicator and the action menu — shared by both card variants. */
function CardContent({
  menu,
  onEdit,
  onDelete,
  interactive,
  selectable,
  selected,
  onToggleSelect,
}: MenuCardProps & { interactive: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const hasActions = Boolean(onEdit || onDelete);
  const hasBanner = Boolean(menu.image_url);

  return (
    <>
      {selectable && (
        <button
          type="button"
          onClick={onToggleSelect}
          aria-label={selected ? "Deselect category" : "Select category"}
          className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
            selected
              ? "bg-primary border-primary"
              : "border-line2 hover:border-primary/50"
          }`}
        >
          {selected && (
            <svg
              viewBox="0 0 12 12"
              className="w-3 h-3 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 6.5 4.8 9.3 10 3.5" />
            </svg>
          )}
        </button>
      )}
      {/* Banner thumbnail (if present) */}
      {hasBanner && (
        <div className="w-10 h-10 rounded-lg overflow-hidden border border-line shrink-0">
          <img
            src={menu.image_url!}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-[14px] font-semibold text-text-primary truncate">
            {menu.name_hi || menu.name}
          </p>
          {hasBanner && (
            <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-bold rounded bg-success-light text-success uppercase shrink-0">
              Banner
            </span>
          )}
        </div>
        <span className="inline-flex items-center mt-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-danger-light text-primary">
          {menu.item_count} {menu.item_count === 1 ? "Item" : "Items"}
        </span>
      </div>

      {hasActions && (
        <div className="relative shrink-0" ref={ref}>
          <button
            onClick={() => setMenuOpen((p) => !p)}
            className={`p-2 rounded-xl hover:bg-surface-hover transition-all duration-150 active:scale-95 ${
              interactive ? "opacity-0 group-hover:opacity-100" : ""
            }`}
          >
            <MoreVertical className="w-4 h-4 text-text-muted" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-line rounded-2xl shadow-pop py-1.5 z-50 animate-in">
              {onEdit && (
                <button
                  onClick={() => {
                    onEdit(menu);
                    setMenuOpen(false);
                  }}
                  className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors rounded-lg mx-0.5"
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>
              )}
              {onDelete && (
                <>
                  <div className="my-1.5 border-t border-divider mx-3" />
                  <button
                    onClick={() => {
                      onDelete(menu.id);
                      setMenuOpen(false);
                    }}
                    className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] font-medium text-danger hover:bg-danger-light transition-colors rounded-lg mx-0.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Read-only variant: no drag handle, no transform. */
function StaticMenuCard({
  menu,
  onEdit,
  onDelete,
  selectable,
  selected,
  onToggleSelect,
}: MenuCardProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-4 bg-white rounded-[20px] border border-line shadow-sm transition-all duration-200 group">
      <CardContent
        menu={menu}
        onEdit={onEdit}
        onDelete={onDelete}
        interactive={false}
        selectable={selectable}
        selected={selected}
        onToggleSelect={onToggleSelect}
      />
    </div>
  );
}

/**
 * The card itself is chosen up front so the sortable variant (and its
 * `useSortable`) only ever mounts inside a `DndContext` — the read-only path
 * must not touch dnd-kit at all.
 */
export default function MenuCard(props: MenuCardProps) {
  if (props.draggable === false) {
    return <StaticMenuCard {...props} />;
  }

  return <SortableMenuCard {...props} />;
}

function SortableMenuCard({
  menu,
  onEdit,
  onDelete,
  selectable,
  selected,
  onToggleSelect,
}: MenuCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
  } = useSortable({ id: menu.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || "transform 350ms cubic-bezier(0.25, 1, 0.5, 1)",
  };

  if (isSortableDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="flex items-center gap-3 px-4 py-4 rounded-[20px] border-2 border-dashed border-primary/25 bg-primary/[0.03] transition-all duration-300"
        aria-label="Dragging"
      >
        <div className="w-5 h-5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="h-4 w-48 bg-primary/10 rounded-md" />
          <div className="h-3 w-16 bg-primary/10 rounded-full mt-2" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-3 px-4 py-4 bg-white rounded-[20px] border border-line shadow-sm transition-all duration-200 cursor-grab active:cursor-grabbing group select-none hover:shadow-md hover:border-[#d9dce0] hover:-translate-y-[1px]"
    >
      <div
        {...attributes}
        {...listeners}
        className="text-text-muted group-hover:text-text-secondary transition-colors shrink-0 cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical className="w-5 h-5" />
      </div>

      <CardContent
        menu={menu}
        onEdit={onEdit}
        onDelete={onDelete}
        interactive
        selectable={selectable}
        selected={selected}
        onToggleSelect={onToggleSelect}
      />
    </div>
  );
}

export function DragOverlayCard({
  menu,
  width,
}: {
  menu: MenuItem;
  width?: number;
}) {
  const hasBanner = Boolean(menu.image_url);

  return (
    <div
      className="flex items-center gap-3 px-4 py-4 bg-white rounded-[20px] border border-primary/30 shadow-pop select-none pointer-events-none"
      style={{
        width: width ? `${width}px` : "100%",
        boxShadow:
          "0 20px 40px -8px rgba(241, 45, 53, 0.18), 0 8px 20px -4px rgba(0,0,0,0.12)",
      }}
    >
      <div className="text-primary/40 shrink-0">
        <GripVertical className="w-5 h-5" />
      </div>

      {hasBanner && (
        <div className="w-10 h-10 rounded-lg overflow-hidden border border-line shrink-0">
          <img src={menu.image_url!} alt="" className="w-full h-full object-cover" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-semibold text-text-primary truncate">
          {menu.name_hi || menu.name}
        </p>
        <span className="inline-flex items-center mt-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-danger-light text-primary">
          {menu.item_count} {menu.item_count === 1 ? "Item" : "Items"}
        </span>
      </div>
    </div>
  );
}
