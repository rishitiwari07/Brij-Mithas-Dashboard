"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  DragEndEvent,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  Minus,
  Plus,
  Save,
  Salad,
  Undo2,
} from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { Field } from "@/components/ui/Field";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  getSection6InitAction,
  saveSection6ConfigAction,
  type Section6Product,
  type Section6Tab,
} from "../section-6-actions";
import {
  SECTION6_BADGE_PRESETS,
  SECTION6_PRODUCT_COUNT_MAX,
  emptySection6MenuConfig,
  section6MenuConfigsEqual,
  section6Summary,
  type Section6BadgeTone,
  type Section6MenuConfig,
  type Section6MenuEntry,
  type Section6ProductBadge,
} from "@/lib/section6-menu";
import { cn } from "@/lib/utils";

const PAGE = "User App";

function money(value: number): string {
  return Number.isInteger(value) ? `₹${value}` : `₹${value.toFixed(2)}`;
}

function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-4 focus-visible:ring-coral/25 disabled:opacity-50",
        checked ? "bg-brand" : "bg-line"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
          checked ? "left-[18px]" : "left-0.5"
        )}
      />
    </button>
  );
}

/** One product's badge control inside an expanded menu row. */
function ProductBadgeRow({
  product,
  badge,
  canEdit,
  onChange,
}: {
  product: Section6Product;
  badge?: Section6ProductBadge;
  canEdit: boolean;
  onChange: (
    updater: (badge: Section6ProductBadge) => Section6ProductBadge
  ) => void;
}) {
  const enabled = badge?.badgeEnabled ?? false;
  const text = badge?.badgeText ?? "Bestseller";

  return (
    <div className="rounded-xl border border-line bg-surface3/30 p-3">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface3">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-ink">
            {product.name}
          </p>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {money(product.price)}
          </p>
        </div>
        <Switch
          checked={enabled}
          disabled={!canEdit}
          onChange={(next) =>
            onChange((badge) => ({ ...badge, badgeEnabled: next }))
          }
          label={`Show badge for ${product.name}`}
        />
      </div>

      {enabled && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          <div className="flex flex-wrap gap-1.5">
            {SECTION6_BADGE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={!canEdit}
                onClick={() =>
                  onChange((badge) => ({ ...badge, badgeText: preset }))
                }
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-50",
                  text === preset
                    ? "bg-brand text-white"
                    : "border border-line bg-white text-ink2 hover:border-brand/40"
                )}
              >
                {preset}
              </button>
            ))}
          </div>

          <Field
            label="Custom badge text"
            value={text}
            maxLength={24}
            disabled={!canEdit}
            onChange={(e) =>
              onChange((badge) => ({ ...badge, badgeText: e.target.value }))
            }
          />
        </div>
      )}
    </div>
  );
}

/** One configured menu row — draggable via its grip handle. */
function SortableMenuRow({
  menu,
  activeCount,
  canEdit,
  products,
  tabs,
  expanded,
  onToggleExpanded,
  onToggleVisible,
  onToggleTab,
  onDecrement,
  onIncrement,
  onUpdateBadge,
}: {
  menu: Section6MenuEntry;
  activeCount: number;
  canEdit: boolean;
  products: Section6Product[];
  tabs: Section6Tab[];
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleVisible: () => void;
  onToggleTab: (tabId: string) => void;
  onDecrement: () => void;
  onIncrement: () => void;
  onUpdateBadge: (
    itemId: string,
    updater: (badge: Section6ProductBadge) => Section6ProductBadge
  ) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: menu.categoryId });
  const maxCount = Math.max(
    1,
    Math.min(activeCount, SECTION6_PRODUCT_COUNT_MAX)
  );

  const badgeCount = menu.products.filter((badge) => badge.badgeEnabled).length;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`rounded-xl border px-3 py-3 transition-colors ${
        menu.visible
          ? "border-line bg-surface"
          : "border-dashed border-line bg-surface2"
      } ${isDragging ? "z-10 opacity-70" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        {canEdit && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${menu.categoryName || "menu"}`}
            className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-text-secondary outline-none transition-colors hover:text-primary focus-visible:ring-4 focus-visible:ring-primary/20 active:cursor-grabbing"
          >
            <GripVertical size={15} />
          </button>
        )}

        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-[13px] font-semibold ${
              menu.visible ? "text-ink" : "text-muted"
            }`}
          >
            {menu.categoryName || "Menu"}
            {badgeCount > 0 && (
              <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10.5px] font-bold text-primary">
                {badgeCount} badge{badgeCount === 1 ? "" : "s"}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            {activeCount > 0
              ? `${activeCount} active product${activeCount === 1 ? "" : "s"}`
              : "No active products — this menu stays hidden in the app."}
            {!menu.visible ? " · Hidden" : ""}
            {menu.tabIds.length === 0 ? " · No tab assigned" : ""}
          </p>
        </div>

        {/* Tab assignment — on the left of the count controls: every saved
            tab as a toggle pill. A menu must be assigned to at least one tab
            to appear in the app; unassigned menus stay hidden. */}
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.length === 0 ? (
            <span className="text-[11.5px] text-muted">
              No Home Screen Tabs yet
            </span>
          ) : (
            tabs.map((tab) => {
              const active = menu.tabIds.includes(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={!canEdit}
                  aria-pressed={active}
                  aria-label={`${active ? "Remove" : "Add"} ${tab.name} for ${menu.categoryName || "this menu"}`}
                  onClick={() => onToggleTab(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-50",
                    active
                      ? "bg-brand text-white"
                      : "border border-line bg-white text-ink2 hover:border-brand/40 hover:text-primary"
                  )}
                >
                  {active && <Check size={11} strokeWidth={3} />}
                  {tab.name}
                </button>
              );
            })
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label={`Fewer ${menu.categoryName} products`}
            onClick={onDecrement}
            disabled={!canEdit || activeCount === 0 || menu.productCount <= 1}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Minus size={15} />
          </button>
          <span className="w-8 text-center text-[15px] font-extrabold tabular-nums text-ink">
            {activeCount === 0 ? "–" : menu.productCount}
          </span>
          <button
            type="button"
            aria-label={`More ${menu.categoryName} products`}
            onClick={onIncrement}
            disabled={!canEdit || activeCount === 0 || menu.productCount >= maxCount}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={15} />
          </button>

          <button
            type="button"
            aria-label={
              menu.visible
                ? `Hide ${menu.categoryName} from the app`
                : `Show ${menu.categoryName} in the app`
            }
            onClick={onToggleVisible}
            disabled={!canEdit}
            className={`ml-1 flex h-8 w-8 items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              menu.visible
                ? "border-primary/30 bg-primary/5 text-primary hover:border-primary/50"
                : "border-line bg-white text-text-secondary hover:border-primary/40 hover:text-primary"
            }`}
          >
            {menu.visible ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>

          <button
            type="button"
            aria-label={
              expanded
                ? `Collapse ${menu.categoryName} product badges`
                : `Manage ${menu.categoryName} product badges`
            }
            onClick={onToggleExpanded}
            disabled={activeCount === 0}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[12px] font-semibold text-ink2">
              Product badges
            </p>
            <p className="text-[11px] text-muted">
              Stored here only — the product record is never modified.
            </p>
          </div>
          {products.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-3 text-center text-[12px] text-muted">
              No active products in this menu.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {products.map((product) => (
                <ProductBadgeRow
                  key={product.id}
                  product={product}
                  badge={menu.products.find(
                    (badge) => badge.itemId === product.id
                  )}
                  canEdit={canEdit}
                  onChange={(updater) =>
                    onUpdateBadge(product.id, updater)
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Section 6 — controls the vertical product sections below Section 5.
 *
 * Every active menu is listed. The owner can drag the rows to set the section
 * order, choose how many of each menu's active products appear, hide a menu
 * with the eye toggle, and expand a menu to set per-product badges (text +
 * tone) exactly like Section 2's cards. Products are read from the menu itself
 * (no uploads here), so a deleted menu or an emptied category disappears from
 * the app automatically.
 */
export default function Section6Page() {
  const { canEdit } = usePageAccess(PAGE);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const [saved, setSaved] = useState<Section6MenuConfig | null>(null);
  const [draft, setDraft] = useState<Section6MenuConfig | null>(null);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [menuProducts, setMenuProducts] = useState<
    Record<string, Section6Product[]>
  >({});
  const [tabs, setTabs] = useState<Section6Tab[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [hasSavedConfig, setHasSavedConfig] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setSaveError("");
    const result = await getSection6InitAction();
    if (!result.ok) {
      setLoadError(result.error || "Could not load the configuration.");
      setLoading(false);
      return;
    }
    const initial = result.config ?? emptySection6MenuConfig();
    setSaved(initial);
    setDraft(initial);
    setCategoryCounts(result.categoryCounts ?? {});
    setMenuProducts(result.menuProducts ?? {});
    setTabs(result.tabs ?? []);
    setHasSavedConfig(result.hasSavedConfig === true);
    setExpanded(new Set());
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const menus = draft?.menus ?? [];
  const dirty = Boolean(
    saved && draft && !section6MenuConfigsEqual(saved, draft)
  );
  const canSave = Boolean(dirty && canEdit && menus.length > 0);

  const updateMenu = (
    categoryId: string,
    updater: (menu: Section6MenuEntry) => Section6MenuEntry
  ) =>
    setDraft((current) => ({
      ...(current ?? emptySection6MenuConfig()),
      menus: (current?.menus ?? []).map((menu) =>
        menu.categoryId === categoryId ? updater(menu) : menu
      ),
    }));

  const updateProductBadge = (
    categoryId: string,
    itemId: string,
    updater: (badge: Section6ProductBadge) => Section6ProductBadge
  ) =>
    setDraft((current) => ({
      ...(current ?? emptySection6MenuConfig()),
      menus: (current?.menus ?? []).map((menu) => {
        if (menu.categoryId !== categoryId) return menu;
        const existing =
          menu.products.find((badge) => badge.itemId === itemId) ?? {
            itemId,
            badgeEnabled: true,
            badgeText: "Bestseller",
            badgeTone: "dark" as Section6BadgeTone,
          };
        const next = updater(existing);
        return {
          ...menu,
          products: [
            ...menu.products.filter((badge) => badge.itemId !== itemId),
            next,
          ],
        };
      }),
    }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = menus.map((menu) => menu.categoryId);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    setDraft((current) => ({
      ...(current ?? emptySection6MenuConfig()),
      menus: arrayMove(current?.menus ?? [], from, to),
    }));
  };

  const save = async () => {
    if (!draft || saving || !canEdit) return;
    setSaving(true);
    setSaveError("");
    const result = await saveSection6ConfigAction(draft);
    setSaving(false);
    if (!result.ok || !result.config) {
      setSaveError(result.error || "Could not save the configuration.");
      return;
    }
    setSaved(result.config);
    setDraft(result.config);
    setHasSavedConfig(true);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 3000);
    if (result.dropped) {
      setSaveError(
        `${result.dropped} saved menu${
          result.dropped === 1 ? " was" : "s were"
        } removed because the category no longer exists.`
      );
    }
  };

  return (
    <DashboardLayout fullWidth>
      <div className="max-w-[1200px]">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link
              href="/apps/user"
              className="mb-2 inline-flex items-center gap-1.5 text-sm text-text-secondary transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to User App
            </Link>
            <h1 className="flex items-center gap-2 text-2xl font-bold leading-tight tracking-tight text-text-primary sm:text-[28px]">
              <LayoutGrid className="h-6 w-6 text-primary" />
              Section 6
            </h1>
            <p className="mt-1.5 max-w-[640px] text-sm text-text-secondary">
              Control the product sections below Section 5: drag to set their
              order, choose how many products each menu shows, hide any menu you
              don&apos;t want in the customer app, and expand a menu to set
              per-product badges (like Best Seller).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <Btn variant="ghost" size="sm" icon={Undo2} onClick={load} disabled={saving}>
                Discard Changes
              </Btn>
            )}
            <Btn
              variant="primary"
              size="sm"
              icon={savedFlash ? Check : Save}
              onClick={() => void save()}
              loading={saving}
              disabled={!canSave}
            >
              {savedFlash ? "Saved" : "Save Changes"}
            </Btn>
          </div>
        </div>

        {saveError && (
          <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
            <AlertCircle size={16} className="shrink-0" />
            {saveError}
          </div>
        )}

        {!loading && !loadError && !hasSavedConfig && (
          <div className="mb-4 flex items-start gap-2 rounded-2xl tint-amber px-4 py-3 text-[13px] font-medium">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>
              Not saved yet — every menu is shown by default. Set the order,
              product counts, visibility and badges, then save.
            </span>
          </div>
        )}

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-surface3" />
        ) : loadError ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center">
            <AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-500" />
            <p className="text-sm text-text-secondary">{loadError}</p>
            <Btn className="mt-4" variant="soft" icon={Undo2} onClick={load}>
              Retry
            </Btn>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-white p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-primary">
                  <Salad size={16} />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-text-primary">
                    Menu sections
                  </h2>
                  <p className="text-[12.5px] text-text-secondary">
                    One section per menu, top to bottom. Drag the grip to
                    reorder; use the eye to hide a menu without deleting it;
                    expand a menu with the chevron to set product badges.
                  </p>
                </div>
              </div>

              {menus.length > 0 ? (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={menus.map((menu) => menu.categoryId)}
                    strategy={rectSortingStrategy}
                  >
                    <div className="flex flex-col gap-2">
                      {menus.map((menu) => {
                        const activeCount = categoryCounts[menu.categoryId] ?? 0;
                        return (
                          <SortableMenuRow
                            key={menu.categoryId}
                            menu={menu}
                            activeCount={activeCount}
                            canEdit={canEdit}
                            products={menuProducts[menu.categoryId] ?? []}
                            tabs={tabs}
                            expanded={expanded.has(menu.categoryId)}
                            onToggleExpanded={() =>
                              setExpanded((current) => {
                                const next = new Set(current);
                                if (next.has(menu.categoryId)) {
                                  next.delete(menu.categoryId);
                                } else {
                                  next.add(menu.categoryId);
                                }
                                return next;
                              })
                            }
                            onToggleVisible={() =>
                              updateMenu(menu.categoryId, (current) => ({
                                ...current,
                                visible: !current.visible,
                              }))
                            }
                            onToggleTab={(tabId) =>
                              updateMenu(menu.categoryId, (current) => {
                                const assigned = current.tabIds ?? [];
                                const next = assigned.includes(tabId)
                                  ? assigned.filter((id) => id !== tabId)
                                  : [...assigned, tabId];
                                return { ...current, tabIds: next };
                              })
                            }
                            onDecrement={() =>
                              updateMenu(menu.categoryId, (current) => ({
                                ...current,
                                productCount: Math.max(
                                  1,
                                  current.productCount - 1
                                ),
                              }))
                            }
                            onIncrement={() =>
                              updateMenu(menu.categoryId, (current) => ({
                                ...current,
                                productCount: Math.min(
                                  Math.max(
                                    1,
                                    Math.min(
                                      activeCount,
                                      SECTION6_PRODUCT_COUNT_MAX
                                    )
                                  ),
                                  current.productCount + 1
                                ),
                              }))
                            }
                            onUpdateBadge={(itemId, updater) =>
                              updateProductBadge(menu.categoryId, itemId, updater)
                            }
                          />
                        );
                      })}
                    </div>
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-text-secondary">
                  No active menu categories found. Add a menu first.
                </div>
              )}

              <p className="mt-3 text-[12px] text-muted">
                {section6Summary(draft ?? emptySection6MenuConfig())}
              </p>
            </div>
          </div>
        )}
      </div>

      {savedFlash && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white animate-in">
          <CheckCircle2 size={16} />
          Section 6 saved
        </div>
      )}
    </DashboardLayout>
  );
}
