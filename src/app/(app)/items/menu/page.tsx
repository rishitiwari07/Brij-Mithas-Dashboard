"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { BookOpen } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { EmptyState } from "@/components/ui/States";
import { SkeletonList } from "@/components/ui/loading";
import { Btn } from "@/components/ui/Btn";
import MenuHeader from "@/components/menu/MenuHeader";
import SearchBar from "@/components/items/SearchBar";
import MenuCard, { DragOverlayCard } from "@/components/menu/MenuCard";
import CreateMenuModal from "@/components/menu/CreateMenuModal";
import EditCategoryModal from "@/components/menu/EditCategoryModal";
import VisibilityChips from "@/components/cities/VisibilityChips";
import { createClient } from "@/lib/supabase/client";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  createMenuCategoryAction,
  updateMenuCategoryAction,
  deleteMenuCategoryAction,
  setCategoriesVisibilityAction,
} from "../actions";
import type { MenuItem } from "@/types/items";

export default function MenuPage() {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeWidth, setActiveWidth] = useState<number>(0);
  const [orderSaved, setOrderSaved] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editCategory, setEditCategory] = useState<MenuItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTabIds, setBulkTabIds] = useState<string[] | null>(null);
  const [bulkCityIds, setBulkCityIds] = useState<string[] | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  // Reordering is a write, so a `view` member gets a plain list: no drag handle,
  // no create, no delete. `updateMenuCategoryAction` / `deleteMenuCategoryAction`
  // refuse the same writes server-side.
  const { canEdit } = usePageAccess();

  const loadMenus = useCallback(async () => {
    const supabase = createClient();
    const [catRes, itemRes] = await Promise.all([
      supabase
        .from("menu_categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("items")
        .select("category_id")
        .eq("is_active", true),
    ]);

    const categories = (catRes.data ?? []) as MenuItem[];
    const items = (itemRes.data ?? []) as { category_id: string | null }[];

    // Count items per category from actual product data.
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.category_id) {
        counts.set(item.category_id, (counts.get(item.category_id) ?? 0) + 1);
      }
    }

    setMenus(
      categories.map((c) => ({
        ...c,
        item_count: counts.get(c.id) ?? 0,
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    async function load() { await loadMenus(); }
    load();
  }, [loadMenus]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadMenus();
    } finally {
      setRefreshing(false);
    }
  }, [loadMenus]);

  const visibleMenus = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return menus;
    return menus.filter((m) => m.name.toLowerCase().includes(q));
  }, [menus, searchInput]);

  // Persist drag-reordered sort_order to database after state updates.
  const prevMenuIds = useRef<string[]>([]);
  useEffect(() => {
    if (loading) return;
    const currentIds = menus.map((m) => m.id);
    if (
      prevMenuIds.current.length > 0 &&
      prevMenuIds.current.join(",") !== currentIds.join(",")
    ) {
      menus.forEach((cat, i) => {
        updateMenuCategoryAction(cat.id, { sort_order: i + 1 }).catch(
          (err) => console.error("Failed to save category order:", err)
        );
      });
    }
    prevMenuIds.current = currentIds;
  }, [menus, loading]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const activeMenu = activeId !== null ? menus.find((m) => m.id === activeId) : null;

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const id = event.active.id as string;
    setActiveId(id);

    // Measure the original card width so DragOverlay matches it.
    const node = event.active.rect.current.initial;
    if (node) {
      setActiveWidth(node.width);
    }
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);
      setActiveWidth(0);

      if (over && active.id !== over.id) {
        setMenus((prev) => {
          const oldIndex = prev.findIndex((m) => m.id === active.id);
          const newIndex = prev.findIndex((m) => m.id === over.id);
          return arrayMove(prev, oldIndex, newIndex);
        });

        setOrderSaved(true);
        setTimeout(() => setOrderSaved(false), 2000);
      }
    },
    []
  );

  async function handleDelete(id: string) {
    if (!canEdit) return;
    if (!confirm("Delete this menu category?")) return;
    try {
      await deleteMenuCategoryAction(id);
      setMenus((prev) => prev.filter((m) => m.id !== id));
    } catch (error) {
      console.error("Failed to delete menu:", error);
    }
  }

  async function handleCreate(
    name: string,
    banner?: { image_url: string; banner_object_key: string } | null,
    visibility?: { tab_ids: string[] | null; city_ids: string[] | null }
  ) {
    if (!canEdit) return;
    try {
      const newMenu = await createMenuCategoryAction(
        name,
        undefined,
        banner ?? undefined,
        visibility
      );
      setMenus((prev) => [...prev, newMenu]);
    } catch (error) {
      console.error("Failed to create menu:", error);
    }
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelected(new Set());
    setBulkOpen(false);
    setBulkError(null);
  }

  async function applyBulkVisibility() {
    if (selected.size === 0) return;
    setBulkSaving(true);
    setBulkError(null);
    const ids = [...selected];
    try {
      await setCategoriesVisibilityAction(ids, {
        tab_ids: bulkTabIds,
        city_ids: bulkCityIds,
      });
      setMenus((prev) =>
        prev.map((m) =>
          ids.includes(m.id)
            ? { ...m, tab_ids: bulkTabIds, city_ids: bulkCityIds }
            : m
        )
      );
      setBulkOpen(false);
      exitSelectMode();
    } catch (error) {
      console.error("Failed to assign visibility:", error);
      setBulkError("Failed to save. Please try again.");
    } finally {
      setBulkSaving(false);
    }
  }

  function handleCategorySaved(updated: MenuItem) {
    setMenus((prev) =>
      prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
    );
    setEditCategory(null);
  }

  function handleEdit(menu: MenuItem) {
    setEditCategory(menu);
  }

  return (
    <DashboardLayout fullWidth>
      <MenuHeader
        onCreateMenu={canEdit ? () => setCreateModalOpen(true) : undefined}
        onRefresh={handleRefresh}
        refreshing={refreshing}
      />

      <SearchBar value={searchInput} onChange={setSearchInput} />

      <div className="flex items-center justify-between mb-4 px-1 gap-3 flex-wrap">
        <p className="text-[12px] text-text-muted">
          {canEdit
            ? "Drag menus to change online display order (also used by mobile app)."
            : "You have view access: the online display order is fixed for you."}
        </p>
        <div className="flex items-center gap-2">
          {orderSaved && (
            <span className="inline-flex items-center px-2.5 py-1 text-[11px] font-semibold rounded-full bg-success-light text-success animate-in">
              Order Saved
            </span>
          )}
          {canEdit && !loading && menus.length > 0 && (
            <>
              {selectMode ? (
                <>
                  <span className="text-[12px] font-semibold text-text-secondary">
                    {selected.size} selected
                  </span>
                  <button
                    onClick={() => {
                      setBulkTabIds(null);
                      setBulkCityIds(null);
                      setBulkOpen(true);
                    }}
                    disabled={selected.size === 0}
                    className="inline-flex items-center h-[32px] px-3.5 text-[12px] font-bold text-white bg-primary rounded-full hover:bg-primary-dark transition-colors disabled:opacity-40"
                  >
                    Assign tabs / cities
                  </button>
                  <button
                    onClick={exitSelectMode}
                    className="text-[12px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                  >
                    Done
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setSelectMode(true)}
                  className="inline-flex items-center h-[32px] px-3.5 text-[12px] font-bold text-text-secondary border border-line rounded-full hover:bg-surface-hover transition-colors"
                >
                  Select
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-line shadow-sm p-6">
          <SkeletonList rows={5} avatar />
        </div>
      ) : menus.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line">
          <EmptyState
            icon={BookOpen}
            title="No menus found"
            description="Create a menu to start organizing your online items."
            minHeight={300}
            action={
              canEdit ? <Btn onClick={() => setCreateModalOpen(true)}>Create menu</Btn> : undefined
            }
          />
        </div>
      ) : visibleMenus.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line">
          <EmptyState
            icon={BookOpen}
            title="No menus match your search"
            description="Try a different search term."
            minHeight={300}
          />
        </div>
      ) : canEdit ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={visibleMenus.map((m) => m.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-3">
              {visibleMenus.map((menu) => (
                <MenuCard
                  key={menu.id}
                  menu={menu}
                  onEdit={selectMode ? undefined : handleEdit}
                  onDelete={selectMode ? undefined : handleDelete}
                  selectable={selectMode}
                  selected={selected.has(menu.id)}
                  onToggleSelect={() => toggleSelect(menu.id)}
                />
              ))}
            </div>
          </SortableContext>

          <DragOverlay
            dropAnimation={{
              duration: 400,
              easing: "cubic-bezier(0.25, 1, 0.5, 1)",
            }}
          >
            {activeMenu ? (
              <DragOverlayCard menu={activeMenu} width={activeWidth} />
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="space-y-3">
          {visibleMenus.map((menu) => (
            <MenuCard key={menu.id} menu={menu} draggable={false} />
          ))}
        </div>
      )}

      {canEdit && (
        <CreateMenuModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          onCreate={handleCreate}
        />
      )}

      {canEdit && (
        <EditCategoryModal
          key={editCategory?.id ?? "__none__"}
          open={editCategory !== null}
          category={editCategory}
          onClose={() => setEditCategory(null)}
          onSaved={handleCategorySaved}
        />
      )}

      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-[8px]"
            onClick={() => !bulkSaving && setBulkOpen(false)}
          />
          <div className="relative bg-white rounded-[24px] shadow-pop w-full max-w-[520px] p-6">
            <h2 className="text-[16px] font-semibold text-text-primary mb-1">
              Assign visibility
            </h2>
            <p className="text-[12px] text-text-secondary mb-4">
              Applies to {selected.size} selected{" "}
              {selected.size === 1 ? "category" : "categories"}.
            </p>
            <VisibilityChips
              tabIds={bulkTabIds}
              cityIds={bulkCityIds}
              onTabIdsChange={setBulkTabIds}
              onCityIdsChange={setBulkCityIds}
              tabsHint="none selected = hidden from all tabs"
            />
            {bulkError && (
              <p className="mt-3 text-[12px] text-red-600">{bulkError}</p>
            )}
            <div className="flex items-center justify-end gap-2.5 mt-5">
              <button
                onClick={() => setBulkOpen(false)}
                disabled={bulkSaving}
                className="px-4 py-2 text-[13px] font-semibold text-text-secondary border border-line rounded-full hover:bg-surface-hover transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={applyBulkVisibility}
                disabled={bulkSaving}
                className="px-5 py-2 text-[13px] font-bold text-white bg-brand rounded-full transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {bulkSaving ? "Saving..." : "Apply"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
