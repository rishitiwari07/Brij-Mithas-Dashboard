"use client";

import { useState, useEffect } from "react";
import { X, Package, Banknote, TrendingUp, Clock, ArrowDownLeft, ArrowUpRight, Trash2 } from "lucide-react";
import type { Rider, RiderLedgerEntry } from "./types";
import { RIDER_STATUS_CONFIG } from "./types";
import { getRiderStats, getLedger } from "@/app/(app)/delivery/actions";
import { usePageAccess } from "@/components/PermissionsProvider";
import SettleCashModal from "./SettleCashModal";

export default function RiderDetailsDrawer({
  rider,
  onClose,
  onDelete,
}: {
  rider: Rider | null;
  onClose: () => void;
  onDelete?: (rider: Rider) => void;
}) {
  const [settleOpen, setSettleOpen] = useState(false);
  const [stats, setStats] = useState({ todayDeliveries: 0, totalCollected: 0, totalSettled: 0, pendingCash: 0 });
  const [ledger, setLedger] = useState<RiderLedgerEntry[]>([]);

  // Settling cash is `Settlements` work even though this drawer opens from the
  // Riders screen, so it asks for that page's level, not the current one.
  const { canEdit: canSettle } = usePageAccess("Settlements");
  const { canEdit: canDelete } = usePageAccess("Riders");

  useEffect(() => {
    if (rider) {
      document.body.style.overflow = "hidden";
      Promise.all([getRiderStats(rider.id), getLedger(rider.id)]).then(([s, l]) => {
        setStats(s);
        setLedger(l as RiderLedgerEntry[]);
      });
      return () => { document.body.style.overflow = ""; };
    }
  }, [rider]);

  if (!rider) return null;

  const st = RIDER_STATUS_CONFIG[rider.status];

  const groupedByDate: Record<string, RiderLedgerEntry[]> = {};
  ledger.forEach((entry) => {
    const date = new Date(entry.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    if (!groupedByDate[date]) groupedByDate[date] = [];
    groupedByDate[date].push(entry);
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div className="relative bg-white w-full max-w-[480px] h-full shadow-pop animate-slide-in flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${rider.avatar_color} flex items-center justify-center text-white text-[13px] font-bold`}>
              {rider.name.split(" ").map((n) => n[0]).join("")}
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-text-primary">{rider.name}</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[12px] text-text-muted">{rider.mobile}</span>
                <span className="flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} /><span className={`text-[11px] font-medium ${st.color}`}>{st.label}</span></span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover transition-colors"><X className="w-4 h-4 text-text-muted" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="p-4 bg-surface-hover rounded-xl">
            <div className="grid grid-cols-2 gap-3 text-[12px]">
              <div><p className="text-text-muted">Vehicle</p><p className="font-medium text-text-primary capitalize">{rider.vehicle_type} {rider.vehicle_number && `(${rider.vehicle_number})`}</p></div>
              <div><p className="text-text-muted">Email</p><p className="font-medium text-text-primary">{rider.email || "—"}</p></div>
            </div>
          </div>

          <div>
            <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-3">Today&apos;s Summary</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-surface-hover rounded-xl"><div className="flex items-center gap-1.5 mb-1"><Package className="w-3 h-3 text-text-muted" /><p className="text-[10px] font-semibold text-text-muted uppercase">Deliveries</p></div><p className="text-[16px] font-bold text-text-primary">{stats.todayDeliveries}</p></div>
              <div className="p-3 bg-surface-hover rounded-xl"><div className="flex items-center gap-1.5 mb-1"><Banknote className="w-3 h-3 text-text-muted" /><p className="text-[10px] font-semibold text-text-muted uppercase">COD Collected</p></div><p className="text-[16px] font-bold text-text-primary">₹{stats.totalCollected.toLocaleString("en-IN")}</p></div>
              <div className="p-3 bg-surface-hover rounded-xl"><div className="flex items-center gap-1.5 mb-1"><TrendingUp className="w-3 h-3 text-text-muted" /><p className="text-[10px] font-semibold text-text-muted uppercase">Settled</p></div><p className="text-[16px] font-bold text-success">₹{stats.totalSettled.toLocaleString("en-IN")}</p></div>
              <div className="p-3 bg-surface-hover rounded-xl"><div className="flex items-center gap-1.5 mb-1"><Clock className="w-3 h-3 text-text-muted" /><p className="text-[10px] font-semibold text-text-muted uppercase">Pending Cash</p></div><p className="text-[16px] font-bold text-warning">₹{stats.pendingCash.toLocaleString("en-IN")}</p></div>
            </div>
          </div>

          <div>
            <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-3">Current Cash Balance</h3>
            <div className="p-4 bg-white border border-line rounded-xl space-y-2">
              <div className="flex justify-between text-[12px]"><span className="text-text-secondary">COD Collected</span><span className="font-semibold text-text-primary">₹{stats.totalCollected.toLocaleString("en-IN")}</span></div>
              <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Previously Settled</span><span className="font-semibold text-text-primary">₹{stats.totalSettled.toLocaleString("en-IN")}</span></div>
              <div className="flex justify-between text-[12px] pt-2 border-t border-divider"><span className="font-semibold text-text-primary">Pending Cash</span><span className="font-bold text-primary">₹{stats.pendingCash.toLocaleString("en-IN")}</span></div>
            </div>
            {canSettle && stats.pendingCash > 0 && (
              <button onClick={() => setSettleOpen(true)} className="mt-3 w-full px-4 py-2.5 text-[13px] font-bold text-white bg-brand rounded-xl hover:shadow-lg hover:shadow-primary/25 transition-all">Settle Cash</button>
            )}
          </div>

          <div>
            <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-3">Recent Activity</h3>
            {Object.entries(groupedByDate).length === 0 ? (
              <p className="text-[12px] text-text-muted text-center py-4">No activity yet</p>
            ) : (
              <div className="space-y-4">
                {Object.entries(groupedByDate).map(([date, entries]) => (
                  <div key={date}>
                    <p className="text-[11px] font-semibold text-text-muted mb-2">{date}</p>
                    <div className="space-y-2">
                      {entries.map((entry) => (
                        <div key={entry.id} className="flex items-start gap-3 p-3 bg-surface-hover rounded-xl">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${entry.type === "collection" ? "bg-success-light" : "bg-danger-light"}`}>
                            {entry.type === "collection" ? <ArrowDownLeft className="w-3.5 h-3.5 text-success" /> : <ArrowUpRight className="w-3.5 h-3.5 text-danger" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium text-text-primary">
                              {entry.type === "collection" ? `COD Collection — Order #${entry.order_id || "—"}` : `Cash Settlement — #${entry.settlement_id || "—"}`}
                            </p>
                            <p className="text-[11px] text-text-muted mt-0.5">{new Date(entry.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</p>
                          </div>
                          <span className={`text-[13px] font-semibold shrink-0 ${entry.type === "collection" ? "text-success" : "text-danger"}`}>
                            {entry.type === "collection" ? "+" : "-"}₹{Math.abs(entry.amount).toLocaleString("en-IN")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {canDelete && onDelete && (
            <button
              onClick={() => onDelete(rider)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-bold text-white bg-danger rounded-xl hover:bg-danger/90 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Rider
            </button>
          )}
        </div>
      </div>

      {canSettle && (
        <SettleCashModal open={settleOpen} rider={rider} pendingCash={stats.pendingCash} onClose={() => setSettleOpen(false)} onSettle={async (payload) => {
        const { createSettlement } = await import("@/app/(app)/delivery/actions");
        await createSettlement(payload);
        const [s, l] = await Promise.all([getRiderStats(rider.id), getLedger(rider.id)]);
        setStats(s);
        setLedger(l as RiderLedgerEntry[]);
        setSettleOpen(false);
      }} />
      )}
    </div>
  );
}
