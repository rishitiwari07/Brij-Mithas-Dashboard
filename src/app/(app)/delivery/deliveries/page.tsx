"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { Search, Eye, Check, ChevronDown, Package } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { EmptyState } from "@/components/ui/States";
import { TableRowsSkeleton } from "@/components/ui/loading";
import { getDeliveries, getAllRiders, updateDeliveryStatus } from "../actions";
import { usePageAccess } from "@/components/PermissionsProvider";
import { type Delivery, type DeliveryStatus, type Rider } from "@/components/delivery/types";
import { DeliveryStatusBadge, PaymentBadge } from "@/components/delivery/Badges";
import DeliveryDetailsDrawer from "@/components/delivery/DeliveryDetailsDrawer";
import { PAGE_SIZE, clampPage, offsetFor, totalPages } from "@/lib/pagination";
import { createRequestGuard, createSearchDebouncer } from "@/lib/list-fetch";
import { endOfDay, monthRange, startOfDay } from "@/lib/date-range";

const statusFilters: { key: DeliveryStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending Acceptance" },
  { key: "assigned", label: "Assigned" },
  { key: "accepted", label: "Accepted" },
  { key: "picked_up", label: "Picked Up" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
];

const dateFilters = ["Today", "Yesterday", "Last 7 Days", "This Month", "Custom"] as const;
type DateFilterType = (typeof dateFilters)[number];

function getDateRange(filter: DateFilterType): { from?: string; to?: string } {
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  // `to` must be END of day: a date-only value casts to midnight in the
  // assigned_at <= filter, which silently excluded every delivery that day.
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
  return {};
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export default function DeliveriesPage() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus | "all">("all");
  const [dateFilter, setDateFilter] = useState<DateFilterType>("Today");
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState<Delivery | null>(null);
  const [loading, setLoading] = useState(true);
  // Pagination
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  // Drop a stale response when a newer request has already started.
  const [requestGuard] = useState(createRequestGuard);
  const { canEdit } = usePageAccess("Deliveries");
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  // Search: the input is instant, only the committed query value is debounced.
  const [searchDebounce] = useState(() =>
    createSearchDebouncer((value) => {
      setSearch(value);
      // Same tick as setSearch, so React batches a single page-1 refetch.
      setPage(1);
    })
  );

  useEffect(() => () => searchDebounce.cancel(), [searchDebounce]);

  const loadDeliveries = useCallback(async () => {
    setLoading(true);
    const seq = requestGuard.begin();
    const range = getDateRange(dateFilter);
    try {
      const result = await getDeliveries(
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
      setDeliveries(result.rows as unknown as Delivery[]);
      setTotal(result.total);
    } catch (error) {
      if (!requestGuard.isCurrent(seq)) return;
      console.error("Failed to load deliveries:", error);
    }
  }, [search, statusFilter, dateFilter, page, requestGuard]);

  // Riders only change rarely — load once on mount, never on search/filter changes.
  useEffect(() => {
    let cancelled = false;
    getAllRiders().then((riderData) => {
      if (!cancelled) setRiders(riderData as Rider[]);
    });
    return () => { cancelled = true; };
  }, []);

  // Deliveries load when filters/page change.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      await loadDeliveries();
      if (!cancelled) setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [loadDeliveries]);

  const handleAccept = useCallback(async (id: string) => {
    setAcceptingId(id);
    try {
      await updateDeliveryStatus(id, "assigned");
      loadDeliveries();
    } catch (error) {
      console.error("Accept failed:", error);
    } finally {
      setAcceptingId(null);
    }
  }, [loadDeliveries]);

  const riderMap = useMemo(() => {
    const map: Record<string, Rider> = {};
    riders.forEach((r) => { map[r.id] = r; });
    return map;
  }, [riders]);

  // Live-ish sync: quietly re-fetch every 30s so rider status changes appear
  // without a manual reload (no spinner flash).
  const refreshQuiet = useCallback(async () => {
    const seq = requestGuard.begin();
    const range = getDateRange(dateFilter);
    try {
      const result = await getDeliveries(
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
      if (result.rows.length === 0 && page > 1 && result.total > 0) return;
      setDeliveries(result.rows as unknown as Delivery[]);
      setTotal(result.total);
    } catch (error) {
      if (!requestGuard.isCurrent(seq)) return;
      console.error("Auto-refresh failed:", error);
    }
  }, [search, statusFilter, dateFilter, page, requestGuard]);

  useEffect(() => {
    const timer = setInterval(refreshQuiet, 30000);
    return () => clearInterval(timer);
  }, [refreshQuiet]);

  return (
    <DashboardLayout fullWidth>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">Deliveries</h1>
        <p className="text-sm text-text-secondary mt-1.5">Track orders assigned to delivery riders.</p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
        <div className="relative flex-1 max-w-xs group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted group-focus-within:text-primary transition-colors" />
          <input type="text" value={searchInput} onChange={(e) => { setSearchInput(e.target.value); searchDebounce(e.target.value); }} placeholder="Search order ID or customer..." className="w-full pl-9 pr-4 py-2.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
        </div>
        <div className="relative">
          <button onClick={() => setDateDropdownOpen(!dateDropdownOpen)} className="flex items-center gap-1.5 px-3 py-2.5 text-[13px] font-medium text-text-primary bg-white border border-line rounded-xl hover:border-primary/40 transition-colors">
            {dateFilter}<ChevronDown className="w-3.5 h-3.5 text-text-muted" />
          </button>
          {dateDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-40 bg-white border border-line rounded-xl shadow-pop z-50 animate-in py-1">
              {dateFilters.map((df) => (
                <button key={df} onClick={() => { setDateFilter(df); setDateDropdownOpen(false); setPage(1); }} className={`w-full text-left px-3.5 py-2 text-[12px] font-medium transition-colors ${dateFilter === df ? "bg-primary/5 text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}>{df}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 mb-5 overflow-x-auto pb-1">
        {statusFilters.map((s) => (
          <button key={s.key} onClick={() => { setStatusFilter(s.key); setPage(1); }} className={`px-3 py-1.5 text-[12px] font-medium rounded-full whitespace-nowrap transition-all ${statusFilter === s.key ? "bg-primary text-white shadow-sm" : "text-text-secondary bg-white border border-line hover:border-primary/40 hover:text-text-primary"}`}>
            {s.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px]">
            <thead>
              <tr className="border-b border-divider">
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Order</th>
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Customer</th>
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Rider</th>
                <th className="text-right px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Amount</th>
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Payment</th>
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Status</th>
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Time</th>
                <th className="text-right px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-6">
                  <TableRowsSkeleton rows={5} cols={8} />
                </td></tr>
              ) : deliveries.length === 0 ? (
                <tr><td colSpan={8} className="px-5 text-center">
                  <EmptyState
                    variant="compact"
                    icon={Package}
                    title="No deliveries found"
                    description="Try changing your filters or search."
                  />
                </td></tr>
              ) : deliveries.map((d) => {
                const rider = riderMap[d.rider_id || ""];
                return (
                  <tr key={d.id} className="border-b border-divider last:border-0 hover:bg-surface3 transition-colors">
                    <td className="px-5 py-3 text-[13px] font-semibold text-text-primary">{d.order_code}</td>
                    <td className="px-5 py-3">
                      <p className="text-[13px] text-text-primary">{d.customer_name}</p>
                      <p className="text-[11px] text-text-muted">{d.customer_mobile}</p>
                    </td>
                    <td className="px-5 py-3 text-[12px] text-text-secondary">{rider?.name || "—"}</td>
                    <td className="px-5 py-3 text-[13px] font-semibold text-text-primary text-right">₹{d.amount.toLocaleString("en-IN")}</td>
                    <td className="px-5 py-3"><PaymentBadge method={d.payment_method} status={d.status} /></td>
                    <td className="px-5 py-3"><DeliveryStatusBadge status={d.status} /></td>
                    <td className="px-5 py-3 text-[12px] text-text-muted">{formatTime(d.assigned_at)}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {d.status === "pending" && canEdit && (
                          <button
                            onClick={() => handleAccept(d.id)}
                            disabled={acceptingId === d.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-primary rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" />
                            {acceptingId === d.id ? "Accepting…" : "Accept"}
                          </button>
                        )}
                        <button onClick={() => setSelectedDelivery(d)} className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-text-primary bg-surface-hover rounded-lg hover:bg-line transition-colors">
                          <Eye className="w-3 h-3" />View
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {!loading && (
        <div className="flex justify-end items-center gap-2 mt-4 px-6">
          <span className="text-[12px] text-muted mr-auto">
            {total} deliver{total === 1 ? "y" : "ies"}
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

      <DeliveryDetailsDrawer delivery={selectedDelivery} rider={selectedDelivery ? riderMap[selectedDelivery.rider_id || ""] : null} onClose={() => setSelectedDelivery(null)} />
    </DashboardLayout>
  );
}
