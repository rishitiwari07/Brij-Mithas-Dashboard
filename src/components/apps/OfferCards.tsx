"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  Check,
  GripVertical,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";

import {
  addOfferCardAction,
  deleteOfferCardAction,
  getOfferCardsSlideAction,
  listOfferCardsAction,
  renameOfferCardAction,
  reorderOfferCardsAction,
  saveOfferCardsSlideAction,
  toggleOfferCardActiveAction,
  type OfferCardSlide,
} from "@/app/(app)/apps/user/offer-cards-actions";
import { Btn } from "@/components/ui/Btn";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { listedChips, type FilterChipRow } from "@/lib/offer-cards-rows";
import { FILTER_CHIP_VISUALS } from "@/lib/offer-cards-shared";
import { cn } from "@/lib/utils";

/**
 * Offer Cards: the app's existing chips, listed here so a restaurant can
 * rename them, hide them, delete them, add a deleted card back, and drag them
 * into the sequence the customer app should show.
 *
 * Colors, icons and sizes are fixed in the app — only the text, visibility,
 * membership and order are configurable here.
 */
export default function OfferCards() {
  const [chips, setChips] = useState<FilterChipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<FilterChipRow | null>(null);

  // Auto-slide for the customer app's sliding cards: toggle + seconds.
  const [slide, setSlide] = useState<OfferCardSlide>({
    enabled: false,
    intervalSeconds: 4,
  });
  const [secondsDraft, setSecondsDraft] = useState("4");
  const [savingSlide, setSavingSlide] = useState(false);
  /// True right after Apply succeeds: the seconds control locks ("Applied")
  /// until the owner edits the value or toggles auto-slide again.
  const [slideApplied, setSlideApplied] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    const result = await listOfferCardsAction();
    if (!result.ok) {
      setLoadError(result.error ?? "Could not load offer cards.");
      setChips([]);
      setLoading(false);
      return;
    }
    const rows = result.chips ?? [];
    setChips(rows);
    setDrafts(Object.fromEntries(rows.map((r) => [r.key, r.name])));
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await listOfferCardsAction();
      if (cancelled) return;
      const rows = result.ok ? (result.chips ?? []) : [];
      setChips(rows);
      setDrafts(Object.fromEntries(rows.map((r) => [r.key, r.name])));
      setLoadError(result.ok ? "" : (result.error ?? "Could not load offer cards."));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getOfferCardsSlideAction();
      if (!cancelled && result.ok && result.slide) {
        setSlide(result.slide);
        setSecondsDraft(String(result.slide.intervalSeconds));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSlide = async (next: OfferCardSlide): Promise<boolean> => {
    if (savingSlide) return false;
    setSavingSlide(true);
    setError("");
    const previous = slide;
    setSlide(next);
    const result = await saveOfferCardsSlideAction(next);
    setSavingSlide(false);
    if (!result.ok) {
      setSlide(previous);
      setError(result.error ?? "Could not save the auto-slide setting.");
      return false;
    }
    if (result.slide) {
      setSlide(result.slide);
      setSecondsDraft(String(result.slide.intervalSeconds));
    }
    flashSaved();
    return true;
  };

  const toggleSlide = () => {
    const nextEnabled = !slide.enabled;
    setSecondsDraft(String(slide.intervalSeconds));
    setSlideApplied(false);
    void updateSlide({ ...slide, enabled: nextEnabled });
  };

  const applySlideSeconds = () => {
    const n = Number(secondsDraft);
    const intervalSeconds = Number.isFinite(n)
      ? Math.min(60, Math.max(1, Math.trunc(n)))
      : 4;
    setSecondsDraft(String(intervalSeconds));
    void updateSlide({ ...slide, enabled: true, intervalSeconds }).then(
      (ok) => {
        if (ok) setSlideApplied(true);
      },
    );
  };

  const flashSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const patchChip = (key: string, patch: Partial<FilterChipRow>) => {
    setChips((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };

  const save = async (chip: FilterChipRow) => {
    if (savingKey) return;
    const name = (drafts[chip.key] ?? "").trim();
    if (!name) {
      setError("Chip name is required.");
      return;
    }
    setSavingKey(chip.key);
    setError("");
    const result = await renameOfferCardAction(chip.key, name);
    setSavingKey(null);
    if (!result.ok) {
      setError(result.error ?? "Could not rename this chip.");
      return;
    }
    patchChip(chip.key, { name });
    setEditingKey(null);
    flashSaved();
  };

  const resetName = async (chip: FilterChipRow) => {
    if (savingKey) return;
    setSavingKey(chip.key);
    setError("");
    const result = await renameOfferCardAction(chip.key, chip.defaultLabel);
    setSavingKey(null);
    if (!result.ok) {
      setError(result.error ?? "Could not reset this chip.");
      return;
    }
    patchChip(chip.key, { name: chip.defaultLabel });
    setDrafts((d) => ({ ...d, [chip.key]: chip.defaultLabel }));
    flashSaved();
  };

  const toggleActive = async (chip: FilterChipRow) => {
    if (savingKey) return;
    setSavingKey(chip.key);
    setError("");
    const result = await toggleOfferCardActiveAction(chip.key, !chip.isActive);
    setSavingKey(null);
    if (!result.ok) {
      setError(result.error ?? "Could not update this chip.");
      return;
    }
    patchChip(chip.key, { isActive: !chip.isActive });
    flashSaved();
  };

  const addChip = async (chip: FilterChipRow) => {
    if (savingKey) return;
    setSavingKey(chip.key);
    setError("");
    const result = await addOfferCardAction(chip.key);
    setSavingKey(null);
    if (!result.ok) {
      setError(result.error ?? "Could not add this card.");
      return;
    }
    // Added cards are listed and immediately visible in the app.
    patchChip(chip.key, { isListed: true, isActive: true });
    flashSaved();
  };

  const removeChip = async (chip: FilterChipRow) => {
    if (savingKey) return;
    setSavingKey(chip.key);
    setError("");
    const result = await deleteOfferCardAction(chip.key);
    setSavingKey(null);
    if (!result.ok) {
      setError(result.error ?? "Could not delete this card.");
      return;
    }
    // Deleted cards leave the rail and move to the end of the Add list, which is
    // exactly where the server returns them on the next load.
    setChips((prev) => {
      const target = prev.find((c) => c.key === chip.key);
      if (!target) return prev;
      return [
        ...prev.filter((c) => c.key !== chip.key),
        { ...target, isListed: false, isActive: false },
      ];
    });
    setEditingKey((k) => (k === chip.key ? null : k));
    flashSaved();
  };

  const listed = listedChips(chips);
  const availableCount = chips.length - listed.length;
  const busy = savingKey !== null || reordering;

  // The menu module's drag behavior: pointer drags start after 5px, touch drags
  // after a short hold (so the page still scrolls), and the grip works with the
  // keyboard too.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  /** Optimistic reorder: the list moves at once and reverts if saving fails. */
  const moveChip = async (activeKey: string, overKey: string) => {
    if (busy || editingKey !== null) return;
    const from = chips.findIndex((c) => c.key === activeKey);
    const to = chips.findIndex((c) => c.key === overKey);
    if (from < 0 || to < 0 || from === to) return;

    const previous = chips;
    const next = arrayMove(chips, from, to);
    setChips(next);
    setReordering(true);
    setError("");
    const result = await reorderOfferCardsAction(listedChips(next).map((c) => c.key));
    setReordering(false);
    if (!result.ok) {
      setChips(previous);
      setError(result.error ?? "Could not save the card order.");
      return;
    }
    flashSaved();
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    void moveChip(String(active.id), String(over.id));
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
            OFFER CARDS
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-text-secondary">
            These are the chips that already exist in the customer app. Rename them, hide them,
            delete them, add a card back, or drag them into the order the app should show — colors,
            icons and size stay exactly as they are.
          </p>
          {!loading && !loadError && (
            <p className="mt-1.5 text-xs font-medium text-text-secondary">
              {listed.length} of {chips.length} cards in your list
              {listed.length > 1 ? " · drag the grip to reorder" : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[13px] font-semibold text-ink2">
            Auto slide
            <button
              type="button"
              role="switch"
              aria-checked={slide.enabled}
              aria-label="Auto slide"
              disabled={loading || Boolean(loadError) || savingSlide}
              onClick={toggleSlide}
              className={cn(
                "relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-4 focus-visible:ring-coral/25 disabled:opacity-50",
                slide.enabled ? "bg-brand" : "bg-line"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
                  slide.enabled ? "left-[18px]" : "left-0.5"
                )}
              />
            </button>
          </label>
          {slide.enabled && (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface3/40 px-3 py-2">
              <span className="text-[12.5px] font-medium text-muted">Slide every</span>
              <input
                type="number"
                min={1}
                max={60}
                value={secondsDraft}
                disabled={slideApplied || savingSlide}
                onChange={(e) => {
                  setSecondsDraft(e.target.value);
                  setSlideApplied(false);
                }}
                className="h-9 w-16 rounded-lg border border-line bg-white px-2 text-center text-[13px] font-semibold text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-50"
                aria-label="Slide interval in seconds"
              />
              <span className="text-[12.5px] font-medium text-muted">seconds</span>
              <Btn
                variant="soft"
                size="sm"
                icon={slideApplied ? Check : Save}
                onClick={applySlideSeconds}
                disabled={savingSlide || slideApplied}
              >
                {slideApplied ? "Applied" : "Apply"}
              </Btn>
            </div>
          )}
          <Btn
            variant="primary"
            icon={Plus}
            onClick={() => {
              setError("");
              setAddOpen(true);
            }}
            disabled={loading || Boolean(loadError)}
          >
            Add
          </Btn>
        </div>
      </div>

      {error && (
        <div className="notice flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          <AlertCircle size={16} className="shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 rounded-2xl border border-line bg-surface animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-2xl tint-red px-4 py-6 text-center">
          <p className="text-sm font-medium text-text-primary">{loadError}</p>
          <button
            type="button"
            onClick={load}
            className="mt-3 px-4 py-2 text-sm font-semibold text-white bg-primary rounded-lg"
          >
            Retry
          </button>
        </div>
      ) : listed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <p className="text-sm font-semibold text-text-primary">No offer cards in your list</p>
          <p className="mt-1 text-xs text-text-secondary">
            Add the chips you want the customer app to show.
          </p>
          <Btn
            className="mt-4"
            icon={Plus}
            onClick={() => {
              setError("");
              setAddOpen(true);
            }}
          >
            Add offer cards
          </Btn>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={listed.map((chip) => chip.key)}
            strategy={verticalListSortingStrategy}
          >
            <div className="flex flex-col gap-3">
              {listed.map((chip) => {
                const editing = editingKey === chip.key;
                const current = editing ? (drafts[chip.key] ?? chip.name) : chip.name;
                const dirty = current.trim() !== chip.name;
                return (
                  <SortableRow
                    key={chip.key}
                    id={chip.key}
                    disabled={busy || editingKey !== null}
                  >
                    <div className="bg-white rounded-2xl border border-line p-4">
                      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
                        <ChipAvatar
                          chipKey={chip.key}
                          title={`${chip.defaultLabel} icon`}
                        />
                        {editing ? (
                          <input
                            type="text"
                            autoFocus
                            value={current}
                            onChange={(e) =>
                              setDrafts((d) => ({ ...d, [chip.key]: e.target.value }))
                            }
                            placeholder={chip.defaultLabel}
                            className="flex-1 min-w-0 px-3 py-2 text-sm border border-line rounded-lg bg-page outline-none focus:border-primary transition-colors"
                          />
                        ) : (
                          <div className="flex-1 min-w-0">
                            <h3 className="text-[15px] font-semibold text-text-primary truncate">
                              {chip.name}
                            </h3>
                            <p className="text-xs text-text-secondary mt-0.5">
                              Default: {chip.defaultLabel} ·{" "}
                              {chip.isActive ? "Active" : "Hidden"}
                            </p>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {editing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => save(chip)}
                                disabled={savingKey !== null || !dirty}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-primary rounded-lg hover:opacity-90 disabled:opacity-50"
                              >
                                <Save className="w-3.5 h-3.5" />
                                {savingKey === chip.key ? "Saving…" : "Save"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingKey(null);
                                  setDrafts((d) => ({ ...d, [chip.key]: chip.name }));
                                }}
                                className="px-3 py-2 text-xs font-semibold border border-line rounded-lg text-text-secondary hover:bg-page"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleActive(chip)}
                                disabled={savingKey !== null}
                                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-50 ${
                                  chip.isActive
                                    ? "border-line text-text-secondary hover:bg-page"
                                    : "border-primary bg-primary/5 text-primary"
                                }`}
                              >
                                {chip.isActive ? "Hide" : "Show"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setError("");
                                  setPendingDelete(chip);
                                }}
                                disabled={savingKey !== null}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-line rounded-lg text-danger hover:bg-page disabled:opacity-50"
                                title="Delete this card"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Delete</span>
                              </button>
                              {chip.name !== chip.defaultLabel && (
                                <button
                                  type="button"
                                  onClick={() => resetName(chip)}
                                  disabled={savingKey !== null}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-line rounded-lg text-text-secondary hover:bg-page disabled:opacity-50"
                                  title="Reset to default name"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setError("");
                                  setEditingKey(chip.key);
                                }}
                                className="p-2 text-text-secondary hover:text-primary transition-colors"
                                title="Rename"
                              >
                                <Pencil size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </SortableRow>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add offer cards"
        description="Pick the chips you want in the customer app. Every card keeps its own color and icon — only the name can change."
        size="md"
        footer={
          <Btn variant="soft" onClick={() => setAddOpen(false)}>
            Done
          </Btn>
        }
      >
        <div className="flex flex-col gap-2">
          {chips.map((chip) => (
            <div
              key={chip.key}
              className="flex items-center gap-3 rounded-2xl border border-line bg-glass p-2.5"
            >
              <ChipAvatar chipKey={chip.key} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold text-ink">{chip.name}</p>
                <p className="text-[11.5px] text-muted">
                  {chip.isListed
                    ? chip.isActive
                      ? "In your list · Active"
                      : "In your list · Hidden"
                    : "Not in your list"}
                </p>
              </div>
              {chip.isListed ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface3 px-2.5 py-1 text-[11px] font-semibold text-ink2">
                  <Check size={12} />
                  Added
                </span>
              ) : (
                <Btn
                  size="sm"
                  icon={Plus}
                  onClick={() => addChip(chip)}
                  loading={savingKey === chip.key}
                  disabled={savingKey !== null}
                >
                  Add
                </Btn>
              )}
            </div>
          ))}
          {availableCount === 0 && (
            <p className="pt-1 text-center text-xs text-muted">
              All offer cards are already in your list.
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void removeChip(pendingDelete);
        }}
        title="Delete offer card?"
        message={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed from your list and hidden in the customer app. You can add it back any time.`
            : ""
        }
        confirmLabel="Delete"
        danger
      />

      {saved && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white animate-in">
          <Check size={16} />
          Offer cards saved
        </div>
      )}
    </div>
  );
}

/**
 * One reorderable row. The grip is the drag activator (the card itself keeps
 * its buttons usable), and the row follows the pointer with the same transform
 * pattern the menu module uses.
 */
function SortableRow({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition: transition ?? undefined }}
      className={`relative pl-7 ${isDragging ? "z-10 opacity-70" : ""}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={disabled}
        className="absolute left-0 top-1/2 flex h-10 w-6 -translate-y-1/2 cursor-grab items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface3 hover:text-text-primary active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
        title="Drag to reorder"
        aria-label="Drag to reorder"
      >
        <GripVertical size={16} />
      </button>
      {children}
    </div>
  );
}

/** The fixed color + icon the app uses for a chip (visuals never change). */
function ChipAvatar({ chipKey, title }: { chipKey: string; title?: string }) {
  const vis =
    FILTER_CHIP_VISUALS[chipKey as keyof typeof FILTER_CHIP_VISUALS] ??
    FILTER_CHIP_VISUALS.under_99;
  const Icon = vis.icon;
  return (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
      style={{ backgroundColor: vis.circle }}
      title={title}
    >
      <Icon className="h-5 w-5 text-white" />
    </div>
  );
}
