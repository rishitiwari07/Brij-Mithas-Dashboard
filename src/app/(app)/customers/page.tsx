"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  Repeat,
  IndianRupee,
  Phone,
  MapPin,
  Calendar,
  ShoppingBag,
  X,
  ExternalLink,
  Search,
} from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { PageHeader } from "@/components/ui/PageHeader";
import RefreshButton from "@/components/ui/RefreshButton";
import { EmptyState } from "@/components/ui/States";
import { TableRowsSkeleton } from "@/components/ui/loading";
import {
  getCustomers,
  type CustomerRecord,
  type CustomersSummary,
} from "./actions";

type SegmentFilter = "all" | "loyal" | "first_order" | "registered";

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function segmentBadge(type: CustomerRecord["customer_type"]) {
  if (type === "loyal") {
    return (
      <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full bg-success-light text-success">
        Loyal
      </span>
    );
  }
  if (type === "first_order") {
    return (
      <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full bg-info-light text-info">
        1st Order
      </span>
    );
  }
  return (
    <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full bg-surface3 text-text-secondary">
      Registered
    </span>
  );
}

function orderStatusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === "delivered") return "bg-success-light text-success";
  if (s === "cancelled" || s === "rejected") return "bg-danger-light text-danger";
  if (s === "preparing") return "bg-warning-light text-warning";
  return "bg-info-light text-info";
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [summary, setSummary] = useState<CustomersSummary>({
    total_customers: 0,
    loyal_customers: 0,
    with_profile: 0,
    new_this_month: 0,
    total_revenue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<SegmentFilter>("all");
  const [selected, setSelected] = useState<CustomerRecord | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await getCustomers();
      setCustomers(data.customers);
      setSummary(data.summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load customers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const data = await getCustomers();
        if (!active) return;
        setCustomers(data.customers);
        setSummary(data.summary);
        setError("");
      } catch (e) {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Failed to load customers.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (segment !== "all" && c.customer_type !== segment) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.latest_address ?? "").toLowerCase().includes(q)
      );
    });
  }, [customers, segment, search]);

  return (
    <DashboardLayout fullWidth>
      <PageHeader
        title="Customers"
        description="See all your customers, their contact details, order history, and spending."
        actions={<RefreshButton onClick={handleRefresh} refreshing={refreshing} />}
      />

      {error && (
        <div className="mb-4 rounded-xl border border-danger/30 bg-danger-light px-4 py-3 text-[13px] font-medium text-danger">
          {error}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <div className="bg-white rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Total Customers
            </span>
            <Users className="w-4 h-4 text-primary" />
          </div>
          <p className="text-[26px] font-bold text-text-primary leading-none">
            {loading ? "—" : summary.total_customers}
          </p>
          <p className="text-[11px] text-text-muted mt-1.5">
            {summary.new_this_month} new this month
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Loyal Customers
            </span>
            <Repeat className="w-4 h-4 text-success" />
          </div>
          <p className="text-[26px] font-bold text-text-primary leading-none">
            {loading ? "—" : summary.loyal_customers}
          </p>
          <p className="text-[11px] text-text-muted mt-1.5">
            2+ orders placed
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              App Profiles
            </span>
            <UserCheck className="w-4 h-4 text-info" />
          </div>
          <p className="text-[26px] font-bold text-text-primary leading-none">
            {loading ? "—" : summary.with_profile}
          </p>
          <p className="text-[11px] text-text-muted mt-1.5">
            Signed up in Customer App
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Customer Spend
            </span>
            <IndianRupee className="w-4 h-4 text-warning" />
          </div>
          <p className="text-[26px] font-bold text-text-primary leading-none">
            {loading ? "—" : formatCurrency(summary.total_revenue)}
          </p>
          <p className="text-[11px] text-text-muted mt-1.5">
            Excludes cancelled &amp; rejected
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[220px] max-w-[420px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile, or address..."
            className="w-full h-[40px] pl-10 pr-4 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All (${customers.length})` },
              {
                id: "loyal",
                label: `Loyal (${summary.loyal_customers})`,
              },
              {
                id: "first_order",
                label: `1st Order (${customers.filter((c) => c.customer_type === "first_order").length})`,
              },
              {
                id: "registered",
                label: `No Orders (${customers.filter((c) => c.customer_type === "registered").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSegment(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                segment === tab.id
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-text-secondary border-line hover:bg-surface-hover"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white rounded-2xl border border-line overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableRowsSkeleton rows={6} cols={6} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No customers found"
            description="Customers appear here as soon as they sign up or place an order."
            minHeight={280}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface3 border-b border-divider text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                  <th className="px-4 py-3">Last Order</th>
                  <th className="px-4 py-3">Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {filtered.map((customer) => (
                  <tr
                    key={customer.key}
                    onClick={() => setSelected(customer)}
                    className="hover:bg-surface-hover transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3 min-w-[160px]">
                        <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[13px] font-bold shrink-0">
                          {customer.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-text-primary truncate">
                            {customer.name}
                          </p>
                          <p className="text-[11px] text-text-muted">
                            {customer.has_profile ? "App Profile" : "Order Guest"}
                            {customer.gender ? ` · ${customer.gender}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[13px] text-text-primary whitespace-nowrap">
                      {customer.phone || "—"}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {segmentBadge(customer.customer_type)}
                    </td>
                    <td className="px-4 py-3.5 text-[13px] font-semibold text-text-primary text-right whitespace-nowrap">
                      {customer.total_orders}
                    </td>
                    <td className="px-4 py-3.5 text-[13px] font-semibold text-text-primary text-right whitespace-nowrap">
                      {formatCurrency(customer.total_spent)}
                    </td>
                    <td className="px-4 py-3.5 text-[12px] text-text-secondary whitespace-nowrap">
                      {formatDate(customer.last_order_at)}
                    </td>
                    <td className="px-4 py-3.5 text-[12px] text-text-secondary max-w-[260px] truncate">
                      {customer.latest_address || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[4px]"
            onClick={() => setSelected(null)}
          />
          <aside className="relative w-full max-w-[460px] bg-white h-full shadow-modal flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-divider flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[16px] font-bold shrink-0">
                  {selected.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[16px] font-bold text-text-primary truncate">
                      {selected.name}
                    </h2>
                    {segmentBadge(selected.customer_type)}
                  </div>
                  <p className="text-[12px] text-text-muted">
                    {selected.has_profile ? "Registered App Profile" : "Customer from Orders"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-xl text-text-muted hover:bg-surface-hover hover:text-text-primary"
                aria-label="Close customer details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Contact & Profile Info */}
              <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5 text-[13px]">
                <div className="flex items-center gap-2.5 text-text-primary">
                  <Phone className="w-4 h-4 text-text-muted shrink-0" />
                  <span className="font-semibold">{selected.phone || "No mobile"}</span>
                </div>
                <div className="flex items-center gap-2.5 text-text-secondary">
                  <Calendar className="w-4 h-4 text-text-muted shrink-0" />
                  <span>
                    First seen: {formatDate(selected.joined_at)}
                    {selected.date_of_birth ? ` · DOB: ${formatDate(selected.date_of_birth)}` : ""}
                  </span>
                </div>
                {selected.latest_address && (
                  <div className="flex items-start gap-2.5 text-text-secondary">
                    <MapPin className="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
                    <span>{selected.latest_address}</span>
                  </div>
                )}
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-line p-3 text-center">
                  <p className="text-[18px] font-bold text-text-primary">
                    {selected.total_orders}
                  </p>
                  <p className="text-[10.5px] font-semibold uppercase text-text-muted">
                    Orders
                  </p>
                </div>
                <div className="rounded-xl border border-line p-3 text-center">
                  <p className="text-[18px] font-bold text-success">
                    {selected.delivered_orders}
                  </p>
                  <p className="text-[10.5px] font-semibold uppercase text-text-muted">
                    Delivered
                  </p>
                </div>
                <div className="rounded-xl border border-line p-3 text-center">
                  <p className="text-[18px] font-bold text-text-primary">
                    {formatCurrency(selected.total_spent)}
                  </p>
                  <p className="text-[10.5px] font-semibold uppercase text-text-muted">
                    Spent
                  </p>
                </div>
              </div>

              {/* Saved Addresses */}
              {selected.addresses.length > 1 && (
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted mb-2">
                    Saved Delivery Addresses ({selected.addresses.length})
                  </h3>
                  <div className="space-y-2">
                    {selected.addresses.map((addr, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-line px-3.5 py-2.5 text-[12px] text-text-secondary flex items-start gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" />
                        <span>{addr}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Orders */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Recent Orders ({selected.recent_orders.length})
                  </h3>
                  {selected.phone && (
                    <Link
                      href={`/orders?search=${encodeURIComponent(selected.phone)}&status=all`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                    >
                      View in Orders <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                </div>

                {selected.recent_orders.length === 0 ? (
                  <p className="text-[12.5px] text-text-muted rounded-xl border border-line p-4 text-center">
                    No orders placed yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selected.recent_orders.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-xl border border-line p-3.5 bg-white"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[12.5px] font-bold text-text-primary">
                            #{order.order_code}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-full uppercase ${orderStatusBadge(order.status)}`}
                          >
                            {order.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="text-[12px] text-text-secondary line-clamp-1">
                          {order.items_preview}
                        </p>
                        <div className="flex items-center justify-between mt-2 text-[11.5px]">
                          <span className="text-text-muted">
                            {formatDateTime(order.created_at)}
                          </span>
                          <span className="font-bold text-text-primary">
                            {formatCurrency(order.final_total)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </DashboardLayout>
  );
}
