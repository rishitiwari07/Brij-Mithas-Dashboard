"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import type { Rider, PaymentMethod } from "./types";

interface SettleCashModalProps {
  open: boolean;
  rider: Rider | null;
  pendingCash: number;
  onClose: () => void;
  onSettle: (settlement: { rider_id: string; amount: number; payment_method: PaymentMethod; reference?: string; notes?: string }) => void;
}

function SettleCashForm({ rider, pendingCash, onClose, onSettle }: { rider: Rider; pendingCash: number; onClose: () => void; onSettle: SettleCashModalProps["onSettle"] }) {
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  function handleSubmit() {
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) { setError("Amount must be greater than 0"); return; }
    if (val > pendingCash) { setError(`Cannot exceed pending amount of ₹${pendingCash.toLocaleString("en-IN")}`); return; }
    onSettle({
      rider_id: rider.id,
      amount: val,
      payment_method: paymentMethod,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  }

  return (
    <>
      <div className="flex items-center justify-between px-6 py-5 border-b border-divider">
        <h2 className="text-[16px] font-bold text-text-primary">Settle Rider Cash</h2>
        <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover transition-colors">
          <X className="w-4 h-4 text-text-muted" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
        <div className="p-3 bg-surface-hover rounded-xl">
          <p className="text-[12px] text-text-secondary">Rider</p>
          <p className="text-[14px] font-semibold text-text-primary">{rider.name}</p>
        </div>
        <div className="p-3 bg-surface-hover rounded-xl">
          <p className="text-[12px] text-text-secondary">Pending Cash</p>
          <p className="text-[14px] font-semibold text-primary">₹{pendingCash.toLocaleString("en-IN")}</p>
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Settlement Amount</label>
          <input type="number" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
          {error && <p className="text-[11px] text-primary mt-1">{error}</p>}
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-text-secondary mb-2">Payment Method</label>
          <div className="flex gap-3">
            {(["cash", "upi", "bank_transfer"] as PaymentMethod[]).map((m) => (
              <label key={m} className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${paymentMethod === m ? "border-primary bg-primary/5" : "border-line hover:border-primary/40"}`}>
                <input type="radio" name="paymentMethod" checked={paymentMethod === m} onChange={() => setPaymentMethod(m)} className="sr-only" />
                <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${paymentMethod === m ? "border-primary" : "border-line2"}`}>
                  {paymentMethod === m && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
                </span>
                <span className="text-[12px] font-medium text-text-primary capitalize">{m === "bank_transfer" ? "Bank Transfer" : m}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Settlement Date</label>
          <input type="date" defaultValue={new Date().toISOString().split("T")[0]} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Reference (Optional)</label>
          <input value={reference} onChange={(e) => setReference(e.target.value)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" placeholder="e.g. UPI reference" />
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Notes (Optional)</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full px-3.5 py-2 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all resize-none" placeholder="Optional notes" />
        </div>
      </div>

      <div className="px-6 py-4 border-t border-divider flex items-center justify-end gap-3">
        <button onClick={onClose} className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors">Cancel</button>
        <button onClick={handleSubmit} className="px-5 py-2 text-[13px] font-bold text-white bg-brand rounded-xl hover:shadow-lg hover:shadow-primary/25 transition-all">Confirm Settlement</button>
      </div>
    </>
  );
}

export default function SettleCashModal({ open, rider, pendingCash, onClose, onSettle }: SettleCashModalProps) {
  if (!open || !rider) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div key={`${rider.id}-${pendingCash}`} className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[470px] max-h-[90vh] flex flex-col animate-in overflow-hidden">
        <SettleCashForm rider={rider} pendingCash={pendingCash} onClose={onClose} onSettle={onSettle} />
      </div>
    </div>
  );
}
