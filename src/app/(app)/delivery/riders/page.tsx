"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { Plus, Search, Eye, TrendingUp, Package, Banknote, Clock, Check, Pencil } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { EmptyState } from "@/components/ui/States";
import { SkeletonList } from "@/components/ui/loading";
import { createRider, updateRider, getRiderStats } from "../actions";
import { RIDER_STATUS_CONFIG, type Rider, type RiderStatus } from "@/components/delivery/types";
import AddRiderModal from "@/components/delivery/AddRiderModal";
import EditRiderModal from "@/components/delivery/EditRiderModal";
import DeleteRiderModal from "@/components/delivery/DeleteRiderModal";
import RiderDetailsDrawer from "@/components/delivery/RiderDetailsDrawer";
import { createClient } from "@/lib/supabase/client";
import { usePageAccess } from "@/components/PermissionsProvider";

const statusFilters: { key: RiderStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "online", label: "Online" },
  { key: "offline", label: "Offline" },
  { key: "on_delivery", label: "On Delivery" },
  { key: "inactive", label: "Inactive" },
];

function RiderCard({
  rider,
  stats,
  currentDelivery,
  onView,
  onEdit,
}: {
  rider: Rider;
  stats: { todayDeliveries: number; totalCollected: number; totalSettled: number; pendingCash: number };
  currentDelivery: { order_code: string; customer_name: string } | null;
  onView: () => void;
  onEdit?: () => void;
}) {
  const st = RIDER_STATUS_CONFIG[rider.status];

  return (
    <div className="bg-white rounded-2xl border border-line shadow-sm p-5">
      <div className="flex items-start gap-3 mb-4">
        <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${rider.avatar_color} flex items-center justify-center text-white text-[13px] font-bold shrink-0`}>
          {rider.name.split(" ").map((n) => n[0]).join("")}
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-text-primary truncate">{rider.name}</p>
          <p className="text-[12px] text-text-muted">{rider.mobile}</p>
        </div>
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          <span className={`w-2 h-2 rounded-full ${st.dot}`} />
          <span className={`text-[11px] font-medium ${st.color}`}>{st.label}</span>
        </div>
      </div>

      {currentDelivery && (
        <div className="mb-4 p-2.5 bg-brandsoft rounded-xl border border-[#f3e8ff]">
          <p className="text-[10px] font-semibold text-brand uppercase tracking-wider">Current Delivery</p>
          <p className="text-[12px] font-medium text-text-primary mt-0.5">{currentDelivery.order_code} → {currentDelivery.customer_name}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-2.5 bg-surface-hover rounded-xl">
          <div className="flex items-center gap-1.5 mb-1">
            <Package className="w-3 h-3 text-text-muted" />
            <p className="text-[10px] font-semibold text-text-muted uppercase">Today&apos;s Deliveries</p>
          </div>
          <p className="text-[16px] font-bold text-text-primary">{stats.todayDeliveries}</p>
        </div>
        <div className="p-2.5 bg-surface-hover rounded-xl">
          <div className="flex items-center gap-1.5 mb-1">
            <Banknote className="w-3 h-3 text-text-muted" />
            <p className="text-[10px] font-semibold text-text-muted uppercase">COD Collected</p>
          </div>
          <p className="text-[16px] font-bold text-text-primary">₹{stats.totalCollected.toLocaleString("en-IN")}</p>
        </div>
        <div className="p-2.5 bg-surface-hover rounded-xl">
          <div className="flex items-center gap-1.5 mb-1">
            <TrendingUp className="w-3 h-3 text-text-muted" />
            <p className="text-[10px] font-semibold text-text-muted uppercase">Settled</p>
          </div>
          <p className="text-[16px] font-bold text-success">₹{stats.totalSettled.toLocaleString("en-IN")}</p>
        </div>
        <div className="p-2.5 bg-surface-hover rounded-xl">
          <div className="flex items-center gap-1.5 mb-1">
            <Clock className="w-3 h-3 text-text-muted" />
            <p className="text-[10px] font-semibold text-text-muted uppercase">Pending Cash</p>
          </div>
          <p className="text-[16px] font-bold text-warning">₹{stats.pendingCash.toLocaleString("en-IN")}</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button onClick={onView} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-[12px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors">
          <Eye className="w-3.5 h-3.5" />
          View Details
        </button>
        {onEdit && (
          <button onClick={onEdit} className="flex items-center justify-center gap-2 px-4 py-2.5 text-[12px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors">
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </button>
        )}
      </div>
    </div>
  );
}

export default function RidersPage() {
  const [riders, setRiders] = useState<Rider[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<RiderStatus | "all">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Rider | null>(null);
  const [selectedRider, setSelectedRider] = useState<Rider | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Rider | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [riderStats, setRiderStats] = useState<Record<string, { todayDeliveries: number; totalCollected: number; totalSettled: number; pendingCash: number }>>({});
  const [currentDeliveries, setCurrentDeliveries] = useState<Record<string, { order_code: string; customer_name: string }>>({});

  // The query lives outside React state so the initial effect and the
  // post-delete refresh share one copy of it.
  const fetchRiders = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("riders")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    return (data ?? []) as Rider[];
  }, []);

  const reloadRiders = useCallback(() => {
    fetchRiders().then((rows) => {
      setRiders(rows);
      setLoading(false);
    });
  }, [fetchRiders]);

  useEffect(() => {
    let cancelled = false;
    fetchRiders().then((rows) => {
      if (cancelled) return;
      setRiders(rows);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [fetchRiders]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (riders.length === 0) return;
    const cancelled = false;
    async function loadAll() {
      const supabase = createClient();
      const statsMap: Record<string, { todayDeliveries: number; totalCollected: number; totalSettled: number; pendingCash: number }> = {};
      const currentMap: Record<string, { order_code: string; customer_name: string }> = {};

      await Promise.all(
        riders.map(async (rider) => {
          statsMap[rider.id] = await getRiderStats(rider.id);
          const { data: active } = await supabase
            .from("deliveries")
            .select("order_code, customer_name")
            .eq("rider_id", rider.id)
            .not("status", "in", "(delivered,cancelled)")
            .limit(1)
            .single();
          if (active) currentMap[rider.id] = active;
        })
      );

      if (!cancelled) {
        setRiderStats(statsMap);
        setCurrentDeliveries(currentMap);
      }
    }
    loadAll();
  }, [riders]);

  const filtered = useMemo(() => {
    let result = riders;
    if (statusFilter !== "all") result = result.filter((r) => r.status === statusFilter);
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((r) => r.name.toLowerCase().includes(q) || r.mobile.includes(q));
    }
    return result;
  }, [riders, search, statusFilter]);

  // `view` members see riders and their stats; adding a rider is an edit.
  const { canEdit } = usePageAccess();

  async function handleAddRider(payload: { name: string; mobile: string; email?: string; vehicleType: string; vehicleNumber?: string }) {
    if (!canEdit) return;
    try {
      const newRider = await createRider({
        name: payload.name,
        mobile: payload.mobile,
        email: payload.email,
        vehicle_type: payload.vehicleType,
        vehicle_number: payload.vehicleNumber,
      });
      setRiders((prev) => [newRider, ...prev]);
      setModalOpen(false);
    } catch (error) {
      console.error("Failed to add rider:", error);
    }
  }

  function handleDeleted(rider: Rider) {
    setDeleteTarget(null);
    setSelectedRider(null);
    setToast(`${rider.name} was deleted.`);
    reloadRiders();
  }

  async function handleUpdateRider(payload: { name: string; mobile: string; email?: string; vehicleType: string; vehicleNumber?: string }) {
    if (!editTarget || !canEdit) return;
    try {
      await updateRider(editTarget.id, {
        name: payload.name,
        mobile: payload.mobile,
        email: payload.email,
        vehicle_type: payload.vehicleType,
        vehicle_number: payload.vehicleNumber,
      });
      setEditTarget(null);
      setToast(`${payload.name}'s details were updated.`);
      reloadRiders();
    } catch (error) {
      console.error("Failed to update rider:", error);
    }
  }

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">Riders</h1>
          <p className="text-sm text-text-secondary mt-1.5">Manage your delivery partners and track their availability.</p>
        </div>
        {canEdit && (
          <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98]">
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            Add Rider
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
        <div className="relative flex-1 max-w-xs group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted group-focus-within:text-primary transition-colors" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search rider by name or mobile..." className="w-full pl-9 pr-4 py-2.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {statusFilters.map((s) => (
            <button key={s.key} onClick={() => setStatusFilter(s.key)} className={`px-3 py-1.5 text-[12px] font-medium rounded-full whitespace-nowrap transition-all ${statusFilter === s.key ? "bg-primary text-white shadow-sm" : "text-text-secondary bg-white border border-line hover:border-primary/40 hover:text-text-primary"}`}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-line p-4">
          <SkeletonList rows={6} avatar />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line">
          <EmptyState
            icon={Package}
            title="No riders found"
            description="Try changing your filters or search."
            minHeight={320}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((rider) => (
            <RiderCard
              key={rider.id}
              rider={rider}
              stats={riderStats[rider.id] || { todayDeliveries: 0, totalCollected: 0, totalSettled: 0, pendingCash: 0 }}
              currentDelivery={currentDeliveries[rider.id] || null}
              onView={() => setSelectedRider(rider)}
              onEdit={canEdit ? () => setEditTarget(rider) : undefined}
            />
          ))}
        </div>
      )}

      {canEdit && (
        <AddRiderModal open={modalOpen} onClose={() => setModalOpen(false)} onAdd={handleAddRider} />
      )}
      {canEdit && (
        <EditRiderModal
          key={editTarget?.id ?? "none"}
          rider={editTarget}
          onClose={() => setEditTarget(null)}
          onSave={handleUpdateRider}
        />
      )}
      <RiderDetailsDrawer
        rider={selectedRider}
        onClose={() => setSelectedRider(null)}
        onDelete={(rider) => setDeleteTarget(rider)}
      />
      {deleteTarget && (
        <DeleteRiderModal rider={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={handleDeleted} />
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg bg-success text-white text-[13px] font-semibold animate-in">
          <Check className="w-4 h-4" />
          {toast}
        </div>
      )}
    </DashboardLayout>
  );
}
