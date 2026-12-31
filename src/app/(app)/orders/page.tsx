"use client";

import { Suspense, useState, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Search, ChevronDown, Package, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import RefreshButton from "@/components/ui/RefreshButton";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { EmptyState } from "@/components/ui/States";
import { SkeletonCard, TopProgressBar } from "@/components/ui/loading";
import OrderCard from "@/components/orders/OrderCard";
import OrderDetailsModal from "@/components/orders/OrderDetailsModal";
import OrderBillModal from "@/components/orders/OrderBillModal";
import { ConfirmDialog } from "@/components/ui/Modal";
import { getOrders, updateOrderStatus } from "./actions";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { PAGE_SIZE, clampPage, offsetFor, totalPages } from "@/lib/pagination";
import { createRequestGuard, createSearchDebouncer } from "@/lib/list-fetch";
import { usePageAccess } from "@/components/PermissionsProvider";
import { endOfDay, monthRange, startOfDay } from "@/lib/date-range";
import {
  type Order,
  type FilterStatus,
  type DateFilter,
  DATE_FILTERS,
} from "@/components/orders/types";

function getDateRange(filter: DateFilter, customDate: string): { from?: string; to?: string } {
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  // `to` must be END of day: a date-only value casts to midnight in the
  // created_at <= filter, which silently excluded every order placed that day.
  if (filter === "Today") return { from: startOfDay(today), to: endOfDay(today) };
  if (filter === "Yesterday") {
    const d = new Date(); d.setDate(d.getDate() - 1);
    const ds = d.toISOString().split("T")[0];
    return { from: startOfDay(ds), to: endOfDay(ds) };
  }
  if (filter === "Last 7 Days") {
    const d = new Date(); d.setDate(d.getDate() - 7);
    return { from: d.toISOString() };
  }
  // monthRange clamps to the real calendar: a hard-coded -31 sent an invalid
  // date for 30-day months (e.g. 2026-09-31), and Postgres returned nothing.
  if (filter === "This Month") {
    return monthRange(now.getFullYear(), now.getMonth() + 1);
  }
  if (filter === "Last Month") {
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return monthRange(d.getFullYear(), d.getMonth() + 1);
  }
  if (filter === "Custom Date" && customDate) {
    return { from: startOfDay(customDate), to: endOfDay(customDate) };
  }
  return {};
}

function OrdersContent() {
  const { canEdit } = usePageAccess("Orders");
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search")?.trim() ?? "";
  const rawStatus = searchParams.get("status")?.trim() ?? "";
  const initialStatus: FilterStatus = [
    "all",
    "new",
    "preparing",
    "ready",
    "out_for_delivery",
    "delivered",
    "cancelled",
    "rejected",
  ].includes(rawStatus)
    ? (rawStatus as FilterStatus)
    : "new";

  const [orders, setOrders] = useState<Order[]>([]);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  // New orders are what staff act on first, so the page opens on that tab.
  const [statusFilter, setStatusFilter] = useState<FilterStatus>(initialStatus);
  const [dateFilter, setDateFilter] = useState<DateFilter>("Today");
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [customDate, setCustomDate] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [billOrder, setBillOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  // Pagination
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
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

  const loadOrders = useCallback(async () => {
    const seq = requestGuard.begin();
    try {
      const range = getDateRange(dateFilter, customDate);
      const result = await getOrders(
        {
          status: statusFilter !== "all" ? statusFilter : undefined,
          search: search || undefined,
          dateFrom: range.from,
          dateTo: range.to,
        },
        PAGE_SIZE,
        offsetFor(page, PAGE_SIZE)
      );
      if (!requestGuard.isCurrent(seq)) return;
      // Page fell past the end (rows deleted): snap back instead of showing empty.
      if (result.rows.length === 0 && page > 1 && result.total > 0) {
        setPage(clampPage(page, result.total, PAGE_SIZE));
        return;
      }
      setOrders(result.rows);
      setTotal(result.total);
      setSelectedOrder((prev) =>
        prev ? result.rows.find((o) => o.id === prev.id) ?? prev : null
      );
      setError("");
    } catch (e) {
      if (!requestGuard.isCurrent(seq)) return;
      setError(e instanceof Error ? e.message : "Failed to load orders.");
    }
  }, [statusFilter, search, dateFilter, customDate, page, requestGuard]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadOrders();
    setRefreshing(false);
  }, [loadOrders]);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    async function fetchOrders() {
      if (!cancelled) await loadOrders();
    }
    fetchOrders();
    return () => { cancelled = true; };
  }, [loadOrders]);

  // Live orders: reload the list whenever any row in `orders` changes
  // (rider progress, customer cancellation, other staff). The subscription is
  // explicitly filtered to THIS restaurant (resolved from the trusted session)
  // — RLS remains the authority; the filter is defense-in-depth.
  useEffect(() => {
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    (async () => {
      const supabase = createClient();
      const { data: rid } = await supabase.rpc("current_restaurant_id");
      if (cancelled || typeof rid !== "string" || !rid) return;
      channel = supabase
        .channel("orders-list")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "orders", filter: `restaurant_id=eq.${rid}` },
          () => {
            void loadOrders();
          }
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) {
        const supabase = createClient();
        supabase.removeChannel(channel);
      }
    };
  }, [loadOrders]);

  const handleStatusChange = useCallback(
    async (order: Order, status: Order["status"]) => {
      setBusyId(order.id);
      try {
        await updateOrderStatus(order.id, status);
        // Keep the popup and the card behind it in lockstep: the list is
        // updated with the new status immediately, then re-fetched to pick up
        // every other server-side change.
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? { ...o, status } : o))
        );
        setSelectedOrder((prev) =>
          prev && prev.id === order.id ? { ...prev, status } : prev
        );
        await loadOrders();
      } catch (e) {
        // DB guard messages (illegal transition, terminal order) land here.
        setError(e instanceof Error ? e.message : "Could not update this order.");
      } finally {
        setBusyId(null);
      }
    },
    [loadOrders]
  );

  // Cancel/reject require explicit confirmation before changing the order.
  const [confirmTarget, setConfirmTarget] = useState<{
    order: Order;
    status: "cancelled" | "rejected";
  } | null>(null);

  const requestStatusChange = useCallback(
    (order: Order, status: Order["status"]) => {
      if (status === "cancelled" || status === "rejected") {
        setConfirmTarget({ order, status });
        return;
      }
      void handleStatusChange(order, status);
    },
    [handleStatusChange]
  );

  const confirmCancellation = useCallback(async () => {
    if (!confirmTarget) return;
    const { order, status } = confirmTarget;
    setConfirmTarget(null);
    await handleStatusChange(order, status);
  }, [confirmTarget, handleStatusChange]);

  const statusLabels: { key: FilterStatus; label: string }[] = [
    { key: "all", label: "All" },
    { key: "new", label: "New" },
    { key: "preparing", label: "Preparing" },
    { key: "ready", label: "Ready" },
    { key: "out_for_delivery", label: "Out For Delivery" },
    { key: "delivered", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
    { key: "rejected", label: "Rejected" },
  ];

  const pendingConfirm = confirmTarget;

  return (
    <>
      <PageHeader
        title="ORDERS"
        description="Manage Brij Mithas app (online) orders. Use POS Admin → Offline Orders for in-store sales."
        actions={<RefreshButton onClick={handleRefresh} refreshing={refreshing} />}
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-6">
          <div className="relative flex-1 max-w-xs group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted group-focus-within:text-primary transition-colors" />
            <input type="text" value={searchInput} onChange={(e) => { setSearchInput(e.target.value); searchDebounce(e.target.value); }} placeholder="Find ID or customer..." className="w-full pl-9 pr-4 py-2.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
          </div>

          <div className="relative">
            <button onClick={() => setDateDropdownOpen(!dateDropdownOpen)} className="flex items-center gap-1.5 px-3 py-2.5 text-[13px] font-medium text-text-primary bg-white border border-line rounded-xl hover:border-primary/40 transition-colors">
              {dateFilter}<ChevronDown className="w-3.5 h-3.5 text-text-muted" />
            </button>
            {dateDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 w-44 bg-white border border-line rounded-xl shadow-pop z-50 animate-in py-1">
                {DATE_FILTERS.map((df) => (
                  <button key={df} onClick={() => { setDateFilter(df); setDateDropdownOpen(false); setPage(1); }} className={`w-full text-left px-3.5 py-2 text-[12px] font-medium transition-colors ${dateFilter === df ? "bg-primary/5 text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}>{df}</button>
                ))}
              </div>
            )}
            {dateFilter === "Custom Date" && (
              <input type="date" value={customDate} onChange={(e) => { setCustomDate(e.target.value); setPage(1); }} className="mt-2 w-full px-3 py-2 text-[12px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15" />
            )}
          </div>
        </div>

      {error && (
        <div className="notice flex items-center gap-2 mb-4 px-4 py-3 bg-danger-light border border-danger/30 rounded-xl text-[13px] text-danger">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError("")} className="text-[12px] font-semibold underline shrink-0">Dismiss</button>
        </div>
      )}

      <div className="flex items-center gap-1 mb-6 overflow-x-auto pb-1">
        {statusLabels.map((s) => (
          <button key={s.key} onClick={() => { setStatusFilter(s.key); setPage(1); }} className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full whitespace-nowrap transition-all duration-200 ${statusFilter === s.key ? "bg-primary text-white shadow-sm" : "text-text-secondary bg-white border border-line hover:border-primary/40 hover:text-text-primary"}`}>{s.label}</button>
        ))}
      </div>

      {refreshing && orders.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line">
          <EmptyState
            icon={Package}
            title="No orders found"
            description="Try changing your filters or search."
            minHeight={320}
          />
        </div>
      ) : (
        <>
          {/* Background refresh: existing orders stay on screen; only a thin
              top bar indicates the revalidation in flight. */}
          {refreshing && <TopProgressBar active className="mb-4 -mt-2" />}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                onDetails={setSelectedOrder}
                onPrintBill={setBillOrder}
                onStatusChange={canEdit ? requestStatusChange : undefined}
                busy={busyId === order.id}
              />
            ))}
          </div>
        </>
      )}

      {/* Pagination */}
      <div className="flex justify-end items-center gap-2 mt-6 px-6">
        <span className="text-[12px] text-muted mr-auto">
          {total} order{total === 1 ? "" : "s"}
        </span>
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page === 1 || refreshing}
          className="text-[12px] font-medium px-3 py-1.5 rounded-lg border border-line bg-white disabled:opacity-50"
        >
          Previous
        </button>
        <span className="text-[12px] text-muted">
          Page {page} of {totalPages(total, PAGE_SIZE)}
        </span>
        <button
          onClick={() => setPage((p) => p + 1)}
          disabled={refreshing || page >= totalPages(total, PAGE_SIZE)}
          className="text-[12px] font-medium px-3 py-1.5 rounded-lg border border-line bg-white disabled:opacity-50"
        >
          Next
        </button>
      </div>

      <OrderDetailsModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onPrintBill={setBillOrder}
        onStatusChange={
          canEdit && selectedOrder
            ? (status) => void requestStatusChange(selectedOrder, status)
            : undefined
        }
        busy={!!busyId && busyId === selectedOrder?.id}
      />

      <OrderBillModal
        order={billOrder}
        onClose={() => setBillOrder(null)}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={confirmCancellation}
        title={pendingConfirm?.status === "cancelled" ? "Cancel this order?" : "Reject this order?"}
        message={
          pendingConfirm?.status === "cancelled"
            ? `Order ${pendingConfirm.order.order_code} will be cancelled and its delivery (if any) will not reach riders.`
            : `Order ${pendingConfirm?.order.order_code} will be rejected. It will never be dispatched to riders.`
        }
        confirmLabel={pendingConfirm?.status === "cancelled" ? "Cancel Order" : "Reject Order"}
        danger
      />
    </>
  );
}

export default function OrdersPage() {
  return (
    <DashboardLayout fullWidth>
      <Suspense fallback={null}>
        <OrdersContent />
      </Suspense>
    </DashboardLayout>
  );
}
