"use client";

import { useState, useMemo, useEffect } from "react";
import { Eye, HandCoins, Banknote, Clock } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { EmptyState } from "@/components/ui/States";
import { TableRowsSkeleton } from "@/components/ui/loading";
import { getRiders, getSettlements, getSettlementSummary, getCollections, createSettlement } from "../actions";
import { type Rider, type RiderSettlement } from "@/components/delivery/types";
import SettleCashModal from "@/components/delivery/SettleCashModal";
import RiderLedger from "@/components/delivery/RiderLedger";
import { usePageAccess } from "@/components/PermissionsProvider";

export default function SettlementsPage() {
  const [riders, setRiders] = useState<Rider[]>([]);
  const [settlements, setSettlements] = useState<RiderSettlement[]>([]);
  const [collections, setCollections] = useState<{ rider_id: string; amount: number }[]>([]);
  const [summary, setSummary] = useState({ totalCollected: 0, totalSettled: 0, pendingCash: 0 });
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [selectedRiderId, setSelectedRiderId] = useState<string>("");
  const [ledgerRider, setLedgerRider] = useState<Rider | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      const [riderData, settlementData, summaryData, collectionData] = await Promise.all([
        getRiders(),
        getSettlements(),
        getSettlementSummary(),
        getCollections(),
      ]);
      if (!cancelled) {
        setRiders(riderData as Rider[]);
        setSettlements(settlementData as RiderSettlement[]);
        setSummary(summaryData);
        setCollections(collectionData as { rider_id: string; amount: number }[]);
        setLoading(false);
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, []);

  const reload = async () => {
    const [settlementData, summaryData, collectionData] = await Promise.all([
      getSettlements(),
      getSettlementSummary(),
      getCollections(),
    ]);
    setSettlements(settlementData as RiderSettlement[]);
    setSummary(summaryData);
    setCollections(collectionData as { rider_id: string; amount: number }[]);
  };

  const riderRows = useMemo(() => {
    return riders.filter((r) => r.status !== "inactive").map((rider) => {
      const collected = collections
        .filter((c) => c.rider_id === rider.id)
        .reduce((sum, c) => sum + c.amount, 0);
      const settled = settlements
        .filter((s) => s.rider_id === rider.id && s.status === "verified")
        .reduce((sum, s) => sum + s.amount, 0);
      return { rider, collected, settled, pending: collected - settled };
    });
  }, [riders, settlements, collections]);

  const selectedRider = riders.find((r) => r.id === selectedRiderId) || null;

  // Settling cash is an edit on this page; `view` members keep the ledger look-up.
  const { canEdit } = usePageAccess();

  async function handleSettle(payload: { rider_id: string; amount: number; payment_method: "cash" | "upi" | "bank_transfer"; reference?: string; notes?: string }) {
    if (!canEdit) return;
    try {
      const newSettlement = await createSettlement(payload);
      setSettlements((prev) => [newSettlement, ...prev]);
      setSettleModalOpen(false);
      setSelectedRiderId("");
      const updatedSummary = await getSettlementSummary();
      setSummary(updatedSummary);
    } catch (error) {
      console.error("Failed to settle:", error);
    }
  }

  return (
    <DashboardLayout fullWidth>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">Rider Settlements</h1>
        <p className="text-sm text-text-secondary mt-1.5">Track cash collected by riders and settle outstanding balances.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-line p-5 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-success-light flex items-center justify-center mb-3"><Banknote className="w-5 h-5 text-success" /></div>
          <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">Total COD Collected</p>
          <p className="text-[22px] font-bold text-text-primary">₹{summary.totalCollected.toLocaleString("en-IN")}</p>
        </div>
        <div className="bg-white rounded-2xl border border-line p-5 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-info-light flex items-center justify-center mb-3"><HandCoins className="w-5 h-5 text-info" /></div>
          <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">Total Settled</p>
          <p className="text-[22px] font-bold text-text-primary">₹{summary.totalSettled.toLocaleString("en-IN")}</p>
        </div>
        <div className="bg-white rounded-2xl border border-line p-5 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-warning-light flex items-center justify-center mb-3"><Clock className="w-5 h-5 text-warning" /></div>
          <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">Pending Rider Cash</p>
          <p className="text-[22px] font-bold text-primary">₹{summary.pendingCash.toLocaleString("en-IN")}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px]">
            <thead>
              <tr className="border-b border-divider">
                <th className="text-left px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Rider</th>
                <th className="text-right px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">COD Collected</th>
                <th className="text-right px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Settled</th>
                <th className="text-right px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Pending</th>
                <th className="text-right px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-5 py-6">
                  <TableRowsSkeleton rows={4} cols={5} />
                </td></tr>
              ) : riderRows.length === 0 ? (
                <tr><td colSpan={5} className="px-5 text-center">
                  <EmptyState
                    variant="compact"
                    icon={HandCoins}
                    title="No settlements found"
                    description="Nothing to settle for the selected period."
                  />
                </td></tr>
              ) : riderRows.map((row) => {
                const pending = row.pending;
                return (
                  <tr key={row.rider.id} className="border-b border-divider last:border-0 hover:bg-surface3 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${row.rider.avatar_color} flex items-center justify-center text-white text-[10px] font-bold`}>
                          {row.rider.name.split(" ").map((n) => n[0]).join("")}
                        </div>
                        <div>
                          <p className="text-[13px] font-semibold text-text-primary">{row.rider.name}</p>
                          <p className="text-[11px] text-text-muted">{row.rider.mobile}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-[13px] font-semibold text-text-primary text-right">₹{row.collected.toLocaleString("en-IN")}</td>
                    <td className="px-5 py-3 text-[13px] font-semibold text-success text-right">₹{row.settled.toLocaleString("en-IN")}</td>
                    <td className="px-5 py-3 text-[13px] font-semibold text-right">
                      {pending > 0 ? <span className="text-primary">₹{pending.toLocaleString("en-IN")}</span> : <span className="text-text-muted">₹0</span>}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => setLedgerRider(row.rider)} className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-text-primary bg-surface-hover rounded-lg hover:bg-line transition-colors">
                          <Eye className="w-3 h-3" />View Ledger
                        </button>
                        {canEdit && pending > 0 && (
                          <button onClick={() => { setSelectedRiderId(row.rider.id); setSettleModalOpen(true); }} className="px-3 py-1.5 text-[11px] font-semibold text-white bg-brand rounded-lg hover:shadow-md transition-all">
                            Settle
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {canEdit && (
        <SettleCashModal open={settleModalOpen} rider={selectedRider} pendingCash={summary.pendingCash} onClose={() => setSettleModalOpen(false)} onSettle={handleSettle} />
      )}
      <RiderLedger rider={ledgerRider} onClose={() => setLedgerRider(null)} />
    </DashboardLayout>
  );
}
