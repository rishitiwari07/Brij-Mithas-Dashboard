"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  GripVertical,
  LayoutGrid,
  Plus,
  Save,
  X,
} from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  getSectionOneCategoriesAction,
  getSectionOneConfigAction,
  getSectionOneTabsAction,
  saveSectionOneConfigAction,
  type SectionOneCategory,
  type SectionOneTab,
} from "../section-1-actions";
import { cn } from "@/lib/utils";

const PAGE = "User App";

type LineKey = "line1" | "line2" | "pool";

const CONTAINER_IDS: Record<LineKey, string> = {
  line1: "container-line1",
  line2: "container-line2",
  pool: "container-pool",
};

/**
 * Section 1 — Category Rail.
 *
 * Two separate horizontal lines make the rail's sequence. Drag cards within a
 * line to reorder, or drag them between the lines and the unassigned tray
 * directly. Arrows remain as an accessible fallback for the same moves.
 * The saved payload stays backward-compatible: a flat sequence (line1 + line2
 * + pool) plus the two line counts.
 */
export default function SectionOnePage() {
  const { canEdit } = usePageAccess(PAGE);

  const [categories, setCategories] = useState<SectionOneCategory[]>([]);
  const [line1, setLine1] = useState<string[]>([]);
  const [line2, setLine2] = useState<string[]>([]);
  const [pool, setPool] = useState<string[]>([]);

  const [tabs, setTabs] = useState<SectionOneTab[]>([]);
  const [selectedTabId, setSelectedTabId] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [overContainer, setOverContainer] = useState<LineKey | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [categoriesResult, configResult, tabsResult] = await Promise.all([
        getSectionOneCategoriesAction(),
        getSectionOneConfigAction(),
        getSectionOneTabsAction(),
      ]);
      if (cancelled) return;

      if (!categoriesResult.ok) {
        setLoadError(categoriesResult.error || "Failed to load categories.");
        setLoading(false);
        return;
      }
      const cats = categoriesResult.categories ?? [];
      setCategories(cats);

      const saved = configResult.ok ? configResult.config : null;
      if (saved && saved.sequence.length > 0) {
        const valid = new Set(cats.map((c) => c.id));
        const keptSeq = saved.sequence.filter((id) => valid.has(id));
        const appended = cats
          .filter((c) => !saved.sequence.includes(c.id))
          .map((c) => c.id);
        const full = [...keptSeq, ...appended];

        const c1 = Math.min(saved.row1Count, full.length);
        const c2 = Math.min(saved.row2Count, Math.max(0, full.length - c1));
        setLine1(full.slice(0, c1));
        setLine2(full.slice(c1, c1 + c2));
        setPool(full.slice(c1 + c2));
        setAssignments(saved.tabAssignments ?? {});
      } else {
        const ids = cats.map((c) => c.id);
        const c1 = Math.min(3, ids.length);
        const c2 = Math.min(2, Math.max(0, ids.length - c1));
        setLine1(ids.slice(0, c1));
        setLine2(ids.slice(c1, c1 + c2));
        setPool(ids.slice(c1 + c2));
      }

      if (tabsResult.ok) {
        const loadedTabs = tabsResult.tabs ?? [];
        setTabs(loadedTabs);
        if (loadedTabs.length > 0 && selectedTabId === null) {
          setSelectedTabId(loadedTabs[0].id);
        }
      }

      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showMessage = (msg: string, isError: boolean) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 4000);
  };

  const containerOf = useCallback((id: string): LineKey => {
    if (line1.includes(id)) return "line1";
    if (line2.includes(id)) return "line2";
    return "pool";
  }, [line1, line2]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(String(event.active.id));
    setOverContainer(null);
  }, []);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const overId = String(event.over?.id ?? "");
    if (overId.startsWith("container-")) {
      const key = (Object.keys(CONTAINER_IDS) as LineKey[]).find(
        (k) => CONTAINER_IDS[k] === overId
      );
      if (key) setOverContainer(key);
      return;
    }
    if (activeId && overId && overId !== activeId) {
      const k = containerOf(overId);
      if (k !== "pool") setOverContainer(k);
    }
  }, [activeId, containerOf]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);
      setOverContainer(null);
      if (!over) return;

      const activeIdValue = String(active.id);
      const overId = String(over.id);
      const source = containerOf(activeIdValue);

      // Destination: a container itself, or the container that owns the
      // hovered card.
      let destination: LineKey | null = null;
      if (overId.startsWith("container-")) {
        const key = (Object.keys(CONTAINER_IDS) as LineKey[]).find(
          (k) => CONTAINER_IDS[k] === overId
        );
        destination = key ?? null;
      } else {
        destination = containerOf(overId);
      }
      if (!destination) return;

      if (source === destination) {
        // Reorder inside the same container.
        const setter = source === "line1" ? setLine1 : source === "line2" ? setLine2 : setPool;
        setter((prev) => {
          const from = prev.indexOf(activeIdValue);
          const to = prev.indexOf(overId);
          if (from === -1 || to === -1 || from === to) return prev;
          return arrayMove(prev, from, to);
        });
        return;
      }

      // Cross-container move: remove from source, insert near the hovered card
      // when the destination owns it, otherwise append at the end.
      const removeFrom = (list: string[]) => list.filter((x) => x !== activeIdValue);
      if (source === "line1") setLine1((p) => removeFrom(p));
      if (source === "line2") setLine2((p) => removeFrom(p));
      if (source === "pool") setPool((p) => removeFrom(p));

      const insertInto = (list: string[]): string[] => {
        const target = destination === "line1" ? line1 : destination === "line2" ? line2 : pool;
        const overIndex = target.indexOf(overId);
        const next = list.filter((x) => x !== activeIdValue);
        if (overIndex >= 0 && destination === containerOf(overId)) {
          const idx = Math.min(overIndex, next.length);
          next.splice(idx, 0, activeIdValue);
          return next;
        }
        return [...next, activeIdValue];
      };
      if (destination === "line1") setLine1(insertInto);
      if (destination === "line2") setLine2(insertInto);
      if (destination === "pool") setPool(insertInto);
    },
    [containerOf, line1, line2, pool]
  );

  const handleSave = useCallback(async () => {
    if (!canEdit || saving) return;
    const sequence = [...line1, ...line2, ...pool];
    if (sequence.length === 0) {
      showMessage("Add at least one category to a line.", true);
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    const result = await saveSectionOneConfigAction({
      version: 1 as const,
      row1Count: line1.length,
      row2Count: line2.length,
      sequence,
      tabAssignments: assignments,
    });
    setSaving(false);
    if (result.ok) {
      showMessage("Section 1 saved — the category rail now uses this layout.", false);
    } else {
      showMessage(result.error || "Save failed. Please retry.", true);
    }
  }, [canEdit, saving, line1, line2, pool, assignments]);

  const handleToggleTab = useCallback((categoryId: string, tabId: string) => {
    setAssignments((prev) => {
      const current = prev[categoryId] ?? [];
      const next = current.includes(tabId)
        ? current.filter((t) => t !== tabId)
        : [...current, tabId];
      const copy = { ...prev };
      if (next.length > 0) copy[categoryId] = next;
      else delete copy[categoryId];
      return copy;
    });
  }, []);

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div>
            <Link
              href="/apps/user"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to User App
            </Link>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/5 text-primary">
                <LayoutGrid size={17} />
              </span>
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
                  Section 1
                </h1>
                <p className="text-sm text-text-secondary mt-0.5">
                  Category rail layout on the customer home screen.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {canEdit && (
              <Btn
                variant="primary"
                icon={Save}
                onClick={handleSave}
                loading={saving}
              >
                {saving ? "Saving..." : "Save Section 1"}
              </Btn>
            )}
          </div>
        </div>

        {error && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {success && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-green-50 text-green-600 text-sm">
            <Check className="w-4 h-4 shrink-0" />
            {success}
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-80 bg-white rounded-2xl border border-line p-6 animate-pulse" />
      ) : loadError ? (
        <div className="bg-white rounded-2xl border border-line p-10 text-center">
          <AlertCircle className="w-8 h-8 mx-auto mb-3 text-red-500" />
          <p className="text-sm text-text-secondary">{loadError}</p>
        </div>
      ) : (
        <div className="max-w-[1100px] flex flex-col gap-6">
          {tabs.length > 0 && (
            <div className="bg-white rounded-2xl border border-line p-6">
              <div className="mb-4">
                <h3 className="text-[15px] font-semibold text-text-primary">
                  Created Tabs
                </h3>
                <p className="text-sm text-text-secondary mt-1">
                  Tap a tab, then press{" "}
                  <span className="font-semibold">+</span> on a card to assign it
                  there. Remove a tab by tapping the <span className="font-semibold">×</span>{" "}
                  on its chip.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {tabs.map((tab) => {
                  const active = selectedTabId === tab.id;
                  const count = Object.values(assignments).filter((ids) =>
                    ids.includes(tab.id)
                  ).length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setSelectedTabId(active ? null : tab.id)}
                      title={`${count} card${count === 1 ? "" : "s"} assigned`}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                        active
                          ? "border-brand bg-brand text-white"
                          : "border-line bg-white text-text-secondary hover:border-brand/40 hover:text-primary"
                      )}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      {tab.name || "Tab"}
                      <span
                        className={cn(
                          "tabular-nums rounded-full px-1.5 min-w-[18px] text-center text-[10.5px] font-bold",
                          active ? "bg-white/20 text-white" : "bg-surface text-muted"
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              {selectedTabId && (
                <p className="mt-3 text-[12px] text-muted">
                  Assigning to:{" "}
                  <span className="font-semibold text-ink">
                    {tabs.find((t) => t.id === selectedTabId)?.name}
                  </span>{" "}
                  — press + on a card to assign it; tap × on its chip to remove.
                </p>
              )}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-line p-6">
            <div className="mb-5">
              <h3 className="text-[15px] font-semibold text-text-primary">
                Sequence — two lines
              </h3>
              <p className="text-sm text-text-secondary mt-1">
                Drag cards inside a line to reorder, or drag them between the
                two lines and the tray. Arrows do the same moves.
              </p>
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragEnd={handleDragEnd}
              onDragCancel={() => {
                setActiveId(null);
                setOverContainer(null);
              }}
            >
              <LineBlock
                containerId={CONTAINER_IDS.line1}
                title="Line 1"
                count={line1.length}
                ids={line1}
                categories={categories}
                canEdit={canEdit}
                isOver={overContainer === "line1"}
                emptyHint="No cards in line 1 — drag cards here."
                tabs={tabs}
                assignments={assignments}
                selectedTabId={selectedTabId}
                onToggleTab={handleToggleTab}
              />

              <div className="my-5 border-t border-line" />

              <LineBlock
                containerId={CONTAINER_IDS.line2}
                title="Line 2"
                count={line2.length}
                ids={line2}
                categories={categories}
                canEdit={canEdit}
                isOver={overContainer === "line2"}
                emptyHint="No cards in line 2 — drag cards here."
                tabs={tabs}
                assignments={assignments}
                selectedTabId={selectedTabId}
                onToggleTab={handleToggleTab}
              />

              <div className="my-5 border-t border-line" />

              <PoolBlock
                containerId={CONTAINER_IDS.pool}
                ids={pool}
                categories={categories}
                canEdit={canEdit}
                isOver={overContainer === "pool"}
                tabs={tabs}
                assignments={assignments}
                selectedTabId={selectedTabId}
                onToggleTab={handleToggleTab}
              />
            </DndContext>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

function LineBlock({
  containerId,
  title,
  count,
  ids,
  categories,
  canEdit,
  isOver,
  emptyHint,
  tabs,
  assignments,
  selectedTabId,
  onToggleTab,
}: {
  containerId: string;
  title: string;
  count: number;
  ids: string[];
  categories: SectionOneCategory[];
  canEdit: boolean;
  isOver: boolean;
  emptyHint: string;
  tabs: SectionOneTab[];
  assignments: Record<string, string[]>;
  selectedTabId: string | null;
  onToggleTab: (categoryId: string, tabId: string) => void;
}) {
  const { setNodeRef, isOver: overDrop } = useDroppable({ id: containerId });

  return (
    <div ref={setNodeRef}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          {title}
        </p>
        <p className="text-xs text-muted tabular-nums">{count} cards</p>
      </div>

      <div
        className={cn(
          "rounded-xl border transition-colors p-2",
          isOver || overDrop ? "border-primary/40 bg-primary/[0.03]" : "border-transparent"
        )}
      >
        {ids.length === 0 ? (
          <div className="h-14 rounded-lg border border-dashed border-line flex items-center justify-center text-xs text-muted px-4 text-center">
            {emptyHint}
          </div>
        ) : (
          <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {ids.map((id) => {
                const category = categories.find((c) => c.id === id);
                if (!category) return null;
                return (
                  <SortableChip
                    key={id}
                    id={id}
                    category={category}
                    canEdit={canEdit}
                    tabs={tabs}
                    assignedTabIds={assignments[id] ?? []}
                    selectedTabId={selectedTabId}
                    onToggleTab={onToggleTab}
                  />
                );
              })}
            </div>
          </SortableContext>
        )}
      </div>
    </div>
  );
}

function PoolBlock({
  containerId,
  ids,
  categories,
  canEdit,
  isOver,
  tabs,
  assignments,
  selectedTabId,
  onToggleTab,
}: {
  containerId: string;
  ids: string[];
  categories: SectionOneCategory[];
  canEdit: boolean;
  isOver: boolean;
  tabs: SectionOneTab[];
  assignments: Record<string, string[]>;
  selectedTabId: string | null;
  onToggleTab: (categoryId: string, tabId: string) => void;
}) {
  const { setNodeRef, isOver: overDrop } = useDroppable({ id: containerId });

  return (
    <div ref={setNodeRef}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          Unassigned tray
        </p>
        <p className="text-xs text-muted tabular-nums">{ids.length} cards</p>
      </div>

      <div
        className={cn(
          "rounded-xl border transition-colors p-3",
          isOver || overDrop ? "border-primary/40 bg-primary/[0.03]" : "border-transparent"
        )}
      >
        {ids.length === 0 ? (
          <div className="h-11 rounded-lg border border-dashed border-line flex items-center justify-center text-xs text-muted">
            All categories are assigned to a line.
          </div>
        ) : (
          <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
            <div className="flex flex-wrap gap-2">
              {ids.map((id) => {
                const category = categories.find((c) => c.id === id);
                if (!category) return null;
                return (
                  <SortableChip
                    key={id}
                    id={id}
                    category={category}
                    canEdit={canEdit}
                    tabs={tabs}
                    assignedTabIds={assignments[id] ?? []}
                    selectedTabId={selectedTabId}
                    onToggleTab={onToggleTab}
                  />
                );
              })}
            </div>
          </SortableContext>
        )}
      </div>
    </div>
  );
}

function SortableChip({
  id,
  category,
  canEdit,
  tabs,
  assignedTabIds,
  selectedTabId,
  onToggleTab,
}: {
  id: string;
  category: SectionOneCategory;
  canEdit: boolean;
  tabs: SectionOneTab[];
  assignedTabIds: string[];
  selectedTabId: string | null;
  onToggleTab: (categoryId: string, tabId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !canEdit });

  const isAssigned = selectedTabId !== null && assignedTabIds.includes(selectedTabId);

  const assignedTabs = tabs.filter((t) => assignedTabIds.includes(t.id));

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition: transition ?? undefined }}
      className={cn(
        "shrink-0 w-[180px] flex flex-col gap-2 rounded-xl border border-line bg-white p-3 shadow-sm",
        isDragging && "z-10 opacity-70",
        isAssigned && "border-brand/50 ring-1 ring-brand/40",
        !category.isActive && "opacity-55"
      )}
    >
      <div className="flex items-center gap-2">
        {canEdit && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag ${category.name}`}
            className="cursor-grab touch-none text-text-secondary hover:text-ink transition-colors active:cursor-grabbing"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        )}
        <CategoryThumb category={category} size={30} />
        <span className="flex-1 text-[12.5px] font-semibold text-text-primary truncate">
          {category.name}
        </span>
        {canEdit && selectedTabId && !isAssigned && (
          <button
            type="button"
            aria-label={`Assign ${category.name} to the selected tab`}
            onClick={() => onToggleTab(id, selectedTabId)}
            className="shrink-0 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-brand/50 hover:text-primary"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {assignedTabs.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {assignedTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              disabled={!canEdit}
              title={`Remove from ${tab.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTab(id, tab.id);
              }}
              className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 pl-1.5 pr-1 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition-colors disabled:opacity-40"
            >
              <span className="max-w-[90px] truncate">{tab.name}</span>
              <X className="w-2.5 h-2.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CategoryThumb({
  category,
  size,
}: {
  category: SectionOneCategory;
  size: number;
}) {
  return (
    <div
      className="rounded-lg overflow-hidden bg-surface3 border border-line shrink-0"
      style={{ width: size, height: size }}
    >
      {category.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={category.imageUrl} alt="" className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-muted">
          {category.name.slice(0, 1).toUpperCase()}
        </div>
      )}
    </div>
  );
}
