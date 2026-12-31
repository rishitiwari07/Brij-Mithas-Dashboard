"use client";

import { useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, Check, GripHorizontal, Pencil, Save } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Btn } from "@/components/ui/Btn";
import RefreshButton from "@/components/ui/RefreshButton";
import { ConfirmDialog } from "@/components/ui/Modal";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  CARD_GRID_SPAN,
  CARD_TITLES,
  DASHBOARD_CARD_VIEWS,
} from "@/components/dashboard/DashboardCards";
import {
  DEFAULT_DASHBOARD_CARD_ORDER,
  isValidDashboardCardOrder,
  type DashboardCardId,
} from "@/lib/dashboard-cards";
import type { DashboardOverview } from "@/components/dashboard/dashboard-types";
import { getDashboardCardOrder, getDashboardOverview, saveDashboardCardOrder } from "@/app/(app)/dashboard/actions";
import { cn } from "@/lib/utils";

const dateFilters = ["Today", "7 Days", "This Month", "Last Month", "Custom"];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const PAGE = "Dashboard";

/** Cards that fill the whole row below `xl` — used by the loading skeleton. */
const isWideCard = (id: DashboardCardId) => CARD_GRID_SPAN[id].includes("sm:col-span-2");

/**
 * One reorderable dashboard card.
 *
 * The card itself is untouched: the wrapper is the grid cell the sortable
 * transform is applied to, `CARD_GRID_SPAN` keeps its width, and the only thing
 * added in edit mode is the grab handle above the card's top edge. The card's
 * own controls are made inert while editing so a drag can never turn into an
 * accidental click.
 */
function SortableCard({
  id,
  editing,
  busy,
  isOver,
  children,
}: {
  id: DashboardCardId;
  editing: boolean;
  busy: boolean;
  isOver: boolean;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !editing || busy,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition: transition ?? undefined }}
      className={cn(
        "relative min-w-0",
        CARD_GRID_SPAN[id],
        isDragging && "z-10 opacity-70",
        isOver && !isDragging && "rounded-3xl outline outline-2 -outline-offset-2 outline-brand/30"
      )}
    >
      {editing && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${CARD_TITLES[id]}`}
          className="absolute -top-2.5 left-1/2 z-20 flex h-6 w-10 -translate-x-1/2 cursor-grab touch-none items-center justify-center rounded-full border border-line bg-surface3 text-muted outline-none transition-colors hover:border-line2 hover:text-ink focus-visible:ring-4 focus-visible:ring-brand/20 active:cursor-grabbing"
        >
          <GripHorizontal size={14} />
        </button>
      )}
      <div className={cn(editing && "pointer-events-none select-none", "h-full")}>{children}</div>
    </div>
  );
}

/**
 * The dashboard overview screen.
 *
 * The cards render in the order this restaurant saved (`app_settings` key
 * `dashboard_card_order`); a member with `edit` on Dashboard can drag them into
 * a new sequence and save it. Outside edit mode the screen is the dashboard it
 * has always been — same cards, same widths, same grid.
 *
 * `initialOrder` is supplied by `/dashboard`, which reads the saved order on the
 * server so that screen never renders a default order first. `/` (the login
 * gate) is client-rendered and loads it after mount, showing skeleton cards in
 * the meantime.
 */
export default function Dashboard({
  initialOrder,
  initialData,
}: {
  initialOrder?: DashboardCardId[];
  initialData?: DashboardOverview | null;
}) {
  const [activeFilter, setActiveFilter] = useState("Today");
  const [overview, setOverview] = useState<DashboardOverview | null>(initialData ?? null);
  const [refreshing, setRefreshing] = useState(false);
  const { canEdit } = usePageAccess(PAGE);

  const [order, setOrder] = useState<DashboardCardId[] | null>(initialOrder ?? null);
  const [baseline, setBaseline] = useState<DashboardCardId[]>(initialOrder ?? []);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [overId, setOverId] = useState<DashboardCardId | null>(null);

  useEffect(() => {
    if (initialOrder) return;

    let cancelled = false;
    getDashboardCardOrder()
      .then((next) => {
        if (cancelled) return;
        setOrder(next);
        setBaseline(next);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = [...DEFAULT_DASHBOARD_CARD_ORDER];
        setOrder(fallback);
        setBaseline(fallback);
      });

    return () => {
      cancelled = true;
    };
  }, [initialOrder]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(timer);
  }, [saved]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const dirty = useMemo(
    () => !!order && order.join(",") !== baseline.join(","),
    [order, baseline]
  );

  const startEditing = () => {
    if (!order) return;
    setBaseline(order);
    setError("");
    setEditing(true);
  };

  const exitEditing = () => {
    setOrder(baseline);
    setEditing(false);
    setError("");
    setConfirmCancel(false);
  };

  const requestCancel = () => {
    if (saving) return;
    if (dirty) {
      setConfirmCancel(true);
      return;
    }
    setEditing(false);
    setError("");
  };

  const saveOrder = async () => {
    if (!order || saving) return;

    if (!isValidDashboardCardOrder(order)) {
      setError("That card order is not valid. Reload the dashboard and try again.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const result = await saveDashboardCardOrder(order);
      if (!result.ok) {
        // Stay in edit mode with the proposed order so a retry needs no redo.
        setError(result.error ?? "Could not save the dashboard layout.");
        return;
      }
      const next = result.order ?? order;
      setOrder(next);
      setBaseline(next);
      setEditing(false);
      setSaved(true);
    } catch {
      setError("Could not save the dashboard layout. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await getDashboardOverview();
      setOverview(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleDragStart = () => setError("");
  const handleDragOver = (event: DragOverEvent) =>
    setOverId((event.over?.id as DashboardCardId) ?? null);
  const handleDragEnd = (event: DragEndEvent) => {
    setOverId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setOrder((prev) => {
      if (!prev) return prev;
      const from = prev.indexOf(active.id as DashboardCardId);
      const to = prev.indexOf(over.id as DashboardCardId);
      if (from === -1 || to === -1) return prev;
      return arrayMove(prev, from, to);
    });
  };
  const handleDragCancel = () => setOverId(null);

  return (
    <>
      <PageHeader
        title={overview?.memberName ? `${greeting()}, ${overview.memberName.split(" ")[0]}` : "Dashboard"}
        subtitle={
          overview?.restaurantName
            ? `${overview.restaurantName} · today's overview`
            : "Here's your restaurant overview for today."
        }
        right={
          <div className="flex items-center gap-2">
            <RefreshButton onClick={handleRefresh} refreshing={refreshing} />

            <div className="flex items-center gap-1 p-0.5 bg-surface3 rounded-xl border border-line overflow-x-auto">
              {dateFilters.map((filter) => (
                <Btn
                  key={filter}
                  variant={activeFilter === filter ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => setActiveFilter(filter)}
                  className="whitespace-nowrap"
                >
                  {filter}
                </Btn>
              ))}
            </div>

            {canEdit && !editing && (
              <Btn variant="soft" size="sm" icon={Pencil} onClick={startEditing} disabled={!order}>
                Edit
              </Btn>
            )}

            {editing && (
              <>
                <Btn variant="ghost" size="sm" onClick={requestCancel} disabled={saving}>
                  Cancel
                </Btn>
                <Btn
                  variant="primary"
                  size="sm"
                  icon={Save}
                  onClick={saveOrder}
                  loading={saving}
                  disabled={!order}
                >
                  Save Changes
                </Btn>
              </>
            )}
          </div>
        }
      />

      {error && (
        <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          <AlertCircle size={16} className="shrink-0" />
          {error}
        </div>
      )}

      {!order ? (
        <div
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 xl:gap-y-6"
          aria-busy="true"
        >
          {DEFAULT_DASHBOARD_CARD_ORDER.map((id) => (
            <div
              key={id}
              className={cn(
                "rounded-3xl border border-line bg-surface neo-2 skeleton",
                CARD_GRID_SPAN[id],
                isWideCard(id) ? "h-[356px]" : "h-[152px]"
              )}
            />
          ))}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <SortableContext items={order} strategy={rectSortingStrategy}>
            <div
              className={cn(
                "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 xl:gap-y-6",
                !editing && "stagger"
              )}
            >
              {order.map((id) => {
                const CardView = DASHBOARD_CARD_VIEWS[id];
                return (
                  <SortableCard
                    key={id}
                    id={id}
                    editing={editing}
                    busy={saving}
                    isOver={overId === id}
                  >
                    <CardView data={overview} editing={editing} />
                  </SortableCard>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={exitEditing}
        title="Discard this order?"
        message="Your new card order has not been saved. Discarding it restores the layout you had when you started editing."
        confirmLabel="Discard changes"
        danger
      />

      {saved && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white animate-in">
          <Check size={16} />
          Dashboard layout saved
        </div>
      )}
    </>
  );
}
