"use client";

import { useState, useEffect, useCallback } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import PageHeader from "@/components/items/PageHeader";
import SearchBar from "@/components/items/SearchBar";
import CategoryFilters from "@/components/items/CategoryFilters";
import ItemsTable from "@/components/items/ItemsTable";
import AddItemForm from "@/components/items/AddItemForm";
import BulkUploadModal from "@/components/items/BulkUploadModal";
import VisibilityChips from "@/components/cities/VisibilityChips";
import { createClient } from "@/lib/supabase/client";
import { usePageAccess } from "@/components/PermissionsProvider";
import { TableRowsSkeleton } from "@/components/ui/loading";
import {
  createItemAction,
  updateItemAction,
  deleteItemAction,
  deleteItemsAction,
  toggleItemStockAction,
  setItemsVisibilityAction,
  getItems,
} from "./actions";
import type { Item, MenuItem, NewItemPayload } from "@/types/items";
import type { NewItem } from "@/components/items/AddItemForm";
import { PAGE_SIZE, clampPage, offsetFor, totalPages } from "@/lib/pagination";
import { createRequestGuard, createSearchDebouncer } from "@/lib/list-fetch";

function formToPayload(data: NewItem): NewItemPayload {
  return {
    name: data.name,
    description: data.description || undefined,
    price: data.price,
    mrp: data.mrp,
    category_id: data.category || null,
    images: data.images.map((img) => ({ id: img.id, url: img.url, key: img.key })),
    in_stock: data.inStock,
    stock_qty: data.stockQty,
    weight: data.weight || null,
    weight_unit: data.weightUnit,
    timing_enabled: data.timingEnabled,
    schedule: {
      days: data.selectedDays,
      start: data.startTime,
      end: data.endTime,
    },
    variants: data.variants,
    city_ids: data.cityIds,
    tab_ids: data.tabIds,
  };
}

export default function ItemsPage() {
  // `searchInput` drives the box instantly; `search` is the committed value.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  // Categories ARE `menu_categories` — the old `categories` table was dropped on
  // 2026-09-16 and `items.category_id` now references this table.
  const [categories, setCategories] = useState<MenuItem[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [visModalOpen, setVisModalOpen] = useState(false);
  const [visTabIds, setVisTabIds] = useState<string[] | null>(null);
  const [visCityIds, setVisCityIds] = useState<string[] | null>(null);
  const [visSaving, setVisSaving] = useState(false);
  const [visError, setVisError] = useState<string | null>(null);
  // Pagination
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  // Drop a stale response when a newer request has already started.
  const [requestGuard] = useState(createRequestGuard);
  // Search: the input is instant, only the committed query value is debounced.
  const [searchDebounce] = useState(() =>
    createSearchDebouncer((value) => {
      setSearch(value);
      setSelectedIds(new Set());
      // Same tick as setSearch, so React batches a single page-1 refetch.
      setPage(1);
    })
  );

  useEffect(() => () => searchDebounce.cancel(), [searchDebounce]);

  // `view` members read the list as-is: no add, bulk upload, edit,
  // delete or stock toggle. The actions refuse those writes as well.
  const { canEdit } = usePageAccess();

  /**
   * Reads the live category list from the database. Called on mount (for the
   * filter chips) and again every time the Add/Edit modal opens, so a category
   * added straight in the database shows up without a page reload.
   */
  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("menu_categories")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) {
      console.error("Failed to load categories:", error);
      setCategoriesError(error.message);
    } else {
      setCategories((data ?? []) as MenuItem[]);
      setCategoriesError("");
    }
    setCategoriesLoading(false);
  }, []);

  const loadItems = useCallback(async () => {
    const seq = requestGuard.begin();
    try {
      const result = await getItems(
        activeCategoryId || undefined,
        search || undefined,
        PAGE_SIZE,
        offsetFor(page, PAGE_SIZE)
      );
      if (!requestGuard.isCurrent(seq)) return;
      // Page fell past the end (rows deleted): snap back instead of showing empty.
      if (result.rows.length === 0 && page > 1 && result.total > 0) {
        setPage(clampPage(page, result.total, PAGE_SIZE));
        return;
      }
      setItems(result.rows);
      setTotal(result.total);
      setLoading(false);
    } catch (error) {
      if (!requestGuard.isCurrent(seq)) return;
      console.error("Failed to load items:", error);
      setLoading(false);
    }
  }, [activeCategoryId, search, page, requestGuard]);

  // Items refetch only when the committed search/category/page change.
  useEffect(() => {
    async function load() { await loadItems(); }
    load();
  }, [loadItems]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadItems(), loadCategories()]);
    } finally {
      setRefreshing(false);
    }
  }, [loadItems, loadCategories]);

  // Categories load once for the filter chips — a page or search change must
  // not refetch them (or flash their loading state over the chips).
  useEffect(() => {
    async function load() { await loadCategories(); }
    load();
  }, [loadCategories]);

  async function handleToggleStock(id: string) {
    if (!canEdit) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, in_stock: !item.in_stock, stock_qty: item.in_stock ? 0 : 50 }
          : item
      )
    );
    try {
      await toggleItemStockAction(id);
    } catch (error) {
      console.error("Failed to toggle stock:", error);
    }
  }

  async function handleAddItem(data: NewItem) {
    if (!canEdit) return;
    try {
      const newItem = await createItemAction(formToPayload(data));
      setItems((prev) => [newItem, ...prev]);
      setAddModalOpen(false);
    } catch (error) {
      console.error("Failed to create item:", error);
    }
  }

  async function handleEditItem(data: NewItem) {
    if (!canEdit || !editingItem) return;
    try {
      const updated = await updateItemAction(editingItem.id, formToPayload(data));
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingItem(null);
      setAddModalOpen(false);
    } catch (error) {
      console.error("Failed to update item:", error);
    }
  }

  async function handleDeleteItem(item: Item) {
    if (!canEdit) return;
    if (!confirm(`Delete "${item.name}"? This action cannot be undone.`)) return;
    try {
      await deleteItemAction(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    } catch (error) {
      console.error("Failed to delete item:", error);
    }
  }

  /* ─── Bulk selection & delete ─── */
  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll(ids: string[]) {
    setSelectedIds((prev) => {
      const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));
      return allSelected ? new Set() : new Set(ids);
    });
  }

  async function handleBulkDelete() {
    if (!canEdit) return;
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (
      !confirm(
        `Delete ${ids.length} item${ids.length === 1 ? "" : "s"}? This action cannot be undone.`
      )
    )
      return;

    setBulkDeleting(true);
    try {
      await deleteItemsAction(ids);
      setItems((prev) => prev.filter((item) => !selectedIds.has(item.id)));
      setSelectedIds(new Set());
    } catch (error) {
      console.error("Failed to delete items:", error);
    } finally {
      setBulkDeleting(false);
    }
  }

  function openAddModal() {
    loadCategories();
    setAddModalOpen(true);
  }

  async function applyBulkVisibility() {
    if (!canEdit || selectedIds.size === 0) return;
    setVisSaving(true);
    setVisError(null);
    const ids = [...selectedIds];
    try {
      await setItemsVisibilityAction(ids, {
        tab_ids: visTabIds,
        city_ids: visCityIds,
      });
      setItems((prev) =>
        prev.map((item) =>
          ids.includes(item.id)
            ? { ...item, tab_ids: visTabIds, city_ids: visCityIds }
            : item
        )
      );
      setVisModalOpen(false);
      setSelectedIds(new Set());
    } catch (error) {
      console.error("Failed to assign visibility:", error);
      setVisError("Failed to save. Please try again.");
    } finally {
      setVisSaving(false);
    }
  }

  function handleOpenEdit(item: Item) {
    if (!canEdit) return;
    loadCategories();
    setEditingItem(item);
    setAddModalOpen(true);
  }

  function handleCloseModal() {
    setAddModalOpen(false);
    setEditingItem(null);
  }

  return (
    <DashboardLayout fullWidth>
      <PageHeader
        onAddItem={canEdit ? openAddModal : undefined}
        onBulkUpload={canEdit ? () => setBulkModalOpen(true) : undefined}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        className="mb-3"
      />

      {/* Changing the filter clears the selection, so a bulk delete can never
          hit rows the member can no longer see. */}
      <SearchBar
        value={searchInput}
        onChange={(value) => {
          setSearchInput(value);
          searchDebounce(value);
        }}
      />

      <CategoryFilters
        categories={categories}
        active={activeCategoryId || ""}
        onChange={(id) => {
          setActiveCategoryId(id);
          setSelectedIds(new Set());
          setPage(1);
        }}
      />

      {loading ? (
        <div className="bg-white rounded-2xl border border-line shadow-sm px-6 py-6">
          <TableRowsSkeleton rows={6} cols={7} />
        </div>
      ) : (
        <ItemsTable
          items={items}
          onToggleStock={canEdit ? handleToggleStock : undefined}
          onEdit={canEdit ? handleOpenEdit : undefined}
          onDelete={canEdit ? handleDeleteItem : undefined}
          selectedIds={canEdit ? selectedIds : undefined}
          onToggleSelect={canEdit ? toggleSelect : undefined}
          onToggleAll={canEdit ? toggleSelectAll : undefined}
          onClearSelection={canEdit ? () => setSelectedIds(new Set()) : undefined}
          onBulkDelete={canEdit ? handleBulkDelete : undefined}
          onBulkVisibility={
            canEdit
              ? () => {
                  setVisTabIds(null);
                  setVisCityIds(null);
                  setVisError(null);
                  setVisModalOpen(true);
                }
              : undefined
          }
          deleting={bulkDeleting}
        />
      )}
      {!loading && (
        <div className="flex justify-end items-center gap-2 mt-4 px-6">
          <span className="text-[12px] text-muted mr-auto">
            {total} item{total === 1 ? "" : "s"}
          </span>
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1 || loading}
            className="text-[12px] font-medium px-3 py-1.5 rounded-lg border border-line bg-white disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-[12px] text-muted">
            Page {page} of {totalPages(total, PAGE_SIZE)}
          </span>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={loading || page >= totalPages(total, PAGE_SIZE)}
            className="text-[12px] font-medium px-3 py-1.5 rounded-lg border border-line bg-white disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}

      {canEdit && (
        <>
          <AddItemForm
            open={addModalOpen}
            onClose={handleCloseModal}
            onCreate={handleAddItem}
            onEdit={handleEditItem}
            editItem={editingItem}
            categories={categories}
            categoriesLoading={categoriesLoading}
            categoriesError={categoriesError}
            onRefreshCategories={loadCategories}
          />
          <BulkUploadModal
            open={bulkModalOpen}
            onClose={() => setBulkModalOpen(false)}
          />
        </>
      )}

      {canEdit && visModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={() => setVisModalOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-pop p-5">
            <h2 className="text-base font-bold text-text-primary mb-1">
              Assign visibility
            </h2>
            <p className="text-[12px] text-text-muted mb-4">
              Applies to {selectedIds.size} selected item
              {selectedIds.size === 1 ? "" : "s"}.
            </p>
            <VisibilityChips
              tabIds={visTabIds}
              cityIds={visCityIds}
              onTabIdsChange={setVisTabIds}
              onCityIdsChange={setVisCityIds}
              tabsHint="none selected = inherit each item's category tabs"
            />
            {visError && (
              <p className="mt-3 text-[12px] text-primary">{visError}</p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setVisModalOpen(false)}
                disabled={visSaving}
                className="text-[13px] font-semibold text-text-secondary hover:text-text-primary px-4 py-2 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={applyBulkVisibility}
                disabled={visSaving}
                className="text-[13px] font-bold text-white bg-primary hover:bg-primary-dark px-4 py-2 rounded-xl disabled:opacity-60"
              >
                {visSaving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
