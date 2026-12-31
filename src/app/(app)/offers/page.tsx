"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { PageHeader } from "@/components/ui/PageHeader";
import RefreshButton from "@/components/ui/RefreshButton";
import SearchBar from "@/components/items/SearchBar";
import OfferFilters from "@/components/offers/OfferFilters";
import OffersTable from "@/components/offers/OffersTable";
import CreateOfferModal from "@/components/offers/CreateOfferModal";
import { usePageAccess } from "@/components/PermissionsProvider";
import { TableRowsSkeleton } from "@/components/ui/loading";
import {
  createCoupon,
  updateCoupon,
  deleteCoupon,
  toggleCouponActive,
  getCoupons,
} from "./actions";
import type { Coupon, NewCouponPayload } from "@/types/items";
import { PAGE_SIZE, clampPage, offsetFor, totalPages } from "@/lib/pagination";
import { createRequestGuard, createSearchDebouncer } from "@/lib/list-fetch";

const FILTER_TYPE: Record<string, Coupon["type"] | undefined> = {
  Percentage: "percentage",
  Flat: "flat",
  BOGO: "bogo",
  Bulk: "bulk",
  "First Order": "first-order",
};

export default function OffersPage() {
  // `searchInput` drives the box instantly; `search` is the committed value.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [total, setTotal] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Pagination
  const [page, setPage] = useState(1);
  // Drop a stale response when a newer request has already started.
  const [requestGuard] = useState(createRequestGuard);
  // Search: the input is instant, only the committed query value is debounced.
  const [searchDebounce] = useState(() =>
    createSearchDebouncer((value) => {
      setSearch(value);
      // Same tick as setSearch, so React batches a single page-1 refetch.
      setPage(1);
    })
  );

  useEffect(() => () => searchDebounce.cancel(), [searchDebounce]);

  const loadCoupons = useCallback(async () => {
    const seq = requestGuard.begin();
    try {
      const result = await getCoupons(
        search || undefined,
        FILTER_TYPE[activeFilter],
        PAGE_SIZE,
        offsetFor(page, PAGE_SIZE)
      );
      if (!requestGuard.isCurrent(seq)) return;
      // Page fell past the end (rows deleted): snap back instead of showing empty.
      if (result.rows.length === 0 && page > 1 && result.total > 0) {
        setPage(clampPage(page, result.total, PAGE_SIZE));
        return;
      }
      setCoupons(result.rows);
      setTotal(result.total);
      setLoading(false);
    } catch (error) {
      if (requestGuard.isCurrent(seq)) {
        console.error("Failed to load offers:", error);
        setLoading(false);
      }
    }
  }, [search, activeFilter, page, requestGuard]);

  useEffect(() => {
    async function load() { await loadCoupons(); }
    load();
  }, [loadCoupons]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadCoupons();
    } finally {
      setRefreshing(false);
    }
  }, [loadCoupons]);

  // `view` members read the offers as-is; the actions refuse the same writes.
  const { canEdit } = usePageAccess();

  async function handleToggleActive(id: string) {
    if (!canEdit) return;
    setCoupons((prev) =>
      prev.map((c) => (c.id === id ? { ...c, is_active: !c.is_active } : c))
    );
    try {
      await toggleCouponActive(id);
    } catch (error) {
      console.error("Failed to toggle coupon:", error);
    }
  }

  async function handleSave(payload: NewCouponPayload, id?: string) {
    if (!canEdit) return;
    if (id) {
      const updated = await updateCoupon(id, payload);
      setCoupons((prev) => prev.map((c) => (c.id === id ? updated : c)));
    } else {
      const newCoupon = await createCoupon(payload);
      setCoupons((prev) => [newCoupon, ...prev]);
      setTotal((t) => t + 1);
    }
    setModalOpen(false);
    setEditingCoupon(null);
  }

  async function handleDelete(coupon: Coupon) {
    if (!canEdit) return;
    if (!confirm(`Delete "${coupon.title}"?`)) return;
    try {
      await deleteCoupon(coupon.id);
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
    } catch (error) {
      console.error("Failed to delete coupon:", error);
    }
  }

  async function handleDuplicate(coupon: Coupon) {
    if (!canEdit) return;
    try {
      const dup = await createCoupon({
        title: `${coupon.title} (Copy)`,
        code: `${coupon.code}_COPY`,
        type: coupon.type,
        value: coupon.value,
        min_order: coupon.min_order,
        max_discount: coupon.max_discount,
        start_date: coupon.start_date,
        end_date: coupon.end_date,
        usage_limit: coupon.usage_limit,
        per_user_limit: coupon.per_user_limit,
        description: coupon.description || undefined,
        bogo_buy: coupon.bogo_buy,
        bogo_get: coupon.bogo_get,
        bulk_min_qty: coupon.bulk_min_qty,
        bulk_discount_percent: coupon.bulk_discount_percent,
      });
      setCoupons((prev) => [dup, ...prev]);
    } catch (error) {
      console.error("Failed to duplicate coupon:", error);
    }
  }

  function handleEdit(coupon: Coupon) {
    setEditingCoupon(coupon);
    setModalOpen(true);
  }

  return (
    <DashboardLayout fullWidth>
      <PageHeader
        title="Offers & Discounts"
        description="Create and manage promotional offers for your shop."
        actions={
          <>
            <RefreshButton onClick={handleRefresh} refreshing={refreshing} />
            {canEdit && (
              <button
                onClick={() => {
                  setEditingCoupon(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                Create New Offer
              </button>
            )}
          </>
        }
      />

      <SearchBar
        value={searchInput}
        onChange={(value) => {
          setSearchInput(value);
          searchDebounce(value);
        }}
      />

      <OfferFilters
        active={activeFilter}
        onChange={(value) => {
          setActiveFilter(value);
          setPage(1);
        }}
      />

      {loading ? (
        <div className="bg-white rounded-2xl border border-line shadow-sm px-6 py-6">
          <TableRowsSkeleton rows={6} cols={6} />
        </div>
      ) : (
        <OffersTable
          offers={coupons}
          onToggleActive={canEdit ? handleToggleActive : undefined}
          onEdit={canEdit ? handleEdit : undefined}
          onDelete={canEdit ? handleDelete : undefined}
          onDuplicate={canEdit ? handleDuplicate : undefined}
        />
      )}
      {!loading && (
        <div className="flex justify-end items-center gap-2 mt-4 px-6">
          <span className="text-[12px] text-muted mr-auto">
            {total} offer{total === 1 ? "" : "s"}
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
        <CreateOfferModal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingCoupon(null);
          }}
          onCreate={handleSave}
          editingCoupon={editingCoupon}
        />
      )}
    </DashboardLayout>
  );
}
