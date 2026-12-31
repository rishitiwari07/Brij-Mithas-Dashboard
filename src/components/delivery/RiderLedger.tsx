"use client";

import { useState, useEffect } from "react";
import { X, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { Rider, RiderLedgerEntry } from "./types";
import { getLedger, getRiderStats } from "@/app/(app)/delivery/actions";

type LedgerRow = RiderLedgerEntry & {
  rider_settlements?:
    | { payment_method?: string; reference?: string | null; notes?: string | null; status?: string }
    | Array<{ payment_method?: string; reference?: string | null; notes?: string | null; status?: string }>;
};

export default function RiderLedger({
  rider,
  onClose,
}: {
  rider: Rider | null;
  onClose: () => void;
}) {
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [stats, setStats] = useState({ totalCollected: 0, totalSettled: 0, pendingCash: 0 });

  useEffect(() => {
    if (rider) {
      document.body.style.overflow = "hidden";
      Promise.all([getLedger(rider.id), getRiderStats(rider.id)]).then(([l, s]) => {
        setLedger(l as LedgerRow[]);
        setStats(s);
      });
      return () => { document.body.style.overflow = ""; };
    }
  }, [rider]);

  if (!rider) return null;

  const settlementOf = (entry: LedgerRow) =>
    Array.isArray(entry.rider_settlements)
      ? entry.rider_settlements[0]
      : entry.rider_settlements;

  const groupedByDate: Record<string, LedgerRow[]> = {};
  ledger.forEach((entry) => {
    const d = new Date(entry.created_at);
    const date = `${d.getDate()} ${d.toLocaleString("en-IN", { month: "short" })}`;
    if (!groupedByDate[date]) groupedByDate[date] = [];
    groupedByDate[date].push(entry);
  });

  const summaryCard = (
    <div className="p-4 bg-white border border-line rounded-xl space-y-2 shrink-0">
      <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Total Collected</span><span className="font-semibold text-success">₹{stats.totalCollected.toLocaleString("en-IN")}</span></div>
      <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Total Settled</span><span className="font-semibold text-text-primary">₹{stats.totalSettled.toLocaleString("en-IN")}</span></div>
      <div className="flex justify-between text-[12px] pt-2 border-t border-divider"><span className="font-semibold text-text-primary">Outstanding</span><span className="font-bold text-primary">₹{stats.pendingCash.toLocaleString("en-IN")}</span></div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div className="relative bg-white w-full max-w-[480px] h-full shadow-pop animate-slide-in flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider shrink-0">
          <div>
            <h2 className="text-[16px] font-bold text-text-primary">{rider.name}</h2>
            <p className="text-[12px] text-text-muted mt-0.5">Rider Cash Ledger</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover transition-colors"><X className="w-4 h-4 text-text-muted" /></button>
        </div>

        <div className="px-6 py-4 border-b border-divider shrink-0">{summaryCard}</div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {Object.entries(groupedByDate).length === 0 ? (
            <p className="text-[12px] text-text-muted text-center py-8">No ledger entries</p>
          ) : (
            <div className="space-y-5">
              {Object.entries(groupedByDate).map(([date, entries]) => (
                <div key={date}>
                  <p className="text-[11px] font-semibold text-text-muted mb-2">{date}</p>
                  <div className="space-y-2">
                    {entries.map((entry) => {
                      const settlement = settlementOf(entry);
                      const d = new Date(entry.created_at);
                      const time = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
                      const method = settlement?.payment_method
                        ? settlement.payment_method.replaceAll("_", " ").toUpperCase()
                        : null;
                      return (
                        <div key={entry.id} className="flex items-start gap-3 p-3 bg-surface-hover rounded-xl">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${entry.type === "collection" ? "bg-success-light" : "bg-danger-light"}`}>
                            {entry.type === "collection" ? <ArrowDownLeft className="w-3.5 h-3.5 text-success" /> : <ArrowUpRight className="w-3.5 h-3.5 text-danger" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium text-text-primary">
                              {entry.type === "collection"
                                ? `COD Collection — Order #${entry.order_id || "—"}`
                                : method
                                  ? `Cash Settlement · ${method}`
                                  : "Cash Settlement"}
                            </p>
                            <p className="text-[11px] text-text-muted mt-0.5">
                              {date}, {time}
                            </p>
                            {settlement?.reference ? (
                              <p className="text-[11px] text-text-muted mt-0.5">Reference: {settlement.reference}</p>
                            ) : null}
                            {settlement?.notes ? (
                              <p className="text-[11px] text-text-muted mt-0.5">Notes: {settlement.notes}</p>
                            ) : null}
                          </div>
                          <span className={`text-[13px] font-semibold shrink-0 ${entry.type === "collection" ? "text-success" : "text-danger"}`}>
                            {entry.type === "collection" ? "+" : "-"}₹{Math.abs(entry.amount).toLocaleString("en-IN")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
