"use client";

import { useEffect } from "react";
import { X, User, MapPin, CheckCircle2 } from "lucide-react";
import type { Delivery, Rider } from "./types";
import { DeliveryStatusBadge, PaymentBadge } from "./Badges";

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

const TIMELINE_STAGES = [
  { key: "assigned_at" as const, label: "Order Created" },
  { key: "accepted_at" as const, label: "Accepted" },
  { key: "picked_up_at" as const, label: "Picked Up" },
  { key: "delivered_at" as const, label: "Delivered" },
];

export default function DeliveryDetailsDrawer({
  delivery,
  rider,
  onClose,
}: {
  delivery: Delivery | null;
  rider: Rider | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (delivery) {
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = ""; };
    }
  }, [delivery]);

  if (!delivery) return null;

  const isCancelled = delivery.status === "cancelled";

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div className="relative bg-white w-full max-w-[480px] h-full shadow-pop animate-slide-in flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider shrink-0">
          <div>
            <h2 className="text-[16px] font-bold text-text-primary">Order #{delivery.order_code}</h2>
            <div className="flex items-center gap-2 mt-1">
              <DeliveryStatusBadge status={delivery.status} />
              <span className="text-[11px] text-text-muted">{formatTime(delivery.assigned_at)}</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover transition-colors"><X className="w-4 h-4 text-text-muted" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="p-4 bg-surface-hover rounded-xl space-y-2">
            <div className="flex items-center gap-2"><User className="w-4 h-4 text-text-muted" /><div><p className="text-[13px] font-semibold text-text-primary">{delivery.customer_name}</p><p className="text-[11px] text-text-muted">{delivery.customer_mobile}</p></div></div>
            <div className="flex items-start gap-2"><MapPin className="w-4 h-4 text-text-muted mt-0.5 shrink-0" /><p className="text-[12px] text-text-secondary">{delivery.address}</p></div>
          </div>

          <div className="p-4 bg-surface-hover rounded-xl">
            <p className="text-[10px] font-semibold text-text-muted uppercase mb-1">Assigned Rider</p>
            <p className="text-[13px] font-semibold text-text-primary">{rider?.name || "—"}</p>
          </div>

          <div className="p-4 bg-surface-hover rounded-xl space-y-2">
            <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Order Amount</span><span className="font-semibold text-text-primary">₹{delivery.amount.toLocaleString("en-IN")}</span></div>
            <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Payment Method</span><span className="font-semibold text-text-primary uppercase">{delivery.payment_method}</span></div>
            <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Payment Status</span><PaymentBadge method={delivery.payment_method} status={delivery.status} /></div>
          </div>

          {!isCancelled && (
            <div>
              <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-3">Delivery Timeline</h3>
              <div className="space-y-0">
                {TIMELINE_STAGES.map((stage, idx) => {
                  const completed = delivery[stage.key] !== null;
                  const isLast = idx === TIMELINE_STAGES.length - 1;
                  return (
                    <div key={stage.key} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${completed ? "bg-success" : "bg-line"}`}>
                          {completed && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                        </div>
                        {!isLast && <div className={`w-0.5 h-6 ${completed ? "bg-success" : "bg-line"}`} />}
                      </div>
                      <div className="pb-4">
                        <p className={`text-[12px] font-medium ${completed ? "text-text-primary" : "text-text-muted"}`}>{stage.label}</p>
                        <p className="text-[11px] text-text-muted">{formatTime(delivery[stage.key])}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {delivery.payment_method === "cod" && !isCancelled && (
            <div className="p-4 bg-white border border-line rounded-xl space-y-2">
              <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-2">COD Details</h3>
              <div className="flex justify-between text-[12px]"><span className="text-text-secondary">COD Expected</span><span className="font-semibold text-text-primary">₹{delivery.amount.toLocaleString("en-IN")}</span></div>
              {delivery.cod_collection_method === "qr" && delivery.cod_payment_status === "paid" ? (
                <>
                  <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Collection Method</span><span className="font-semibold text-info">UPI QR (Merchant)</span></div>
                  <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Collection Status</span><span className="font-semibold text-success">Paid to Merchant</span></div>
                  {delivery.cod_qr_reference && (
                    <div className="flex justify-between text-[12px]"><span className="text-text-secondary">QR Reference</span><span className="font-mono text-[11px] text-text-primary">{delivery.cod_qr_reference}</span></div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Cash Collected</span><span className="font-semibold text-success">₹{delivery.cod_collected.toLocaleString("en-IN")}</span></div>
                  <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Collection Status</span><span className={`font-semibold ${delivery.cod_collected > 0 || delivery.cod_payment_status === "paid" ? "text-success" : "text-warning"}`}>{delivery.cod_collected > 0 || delivery.cod_payment_status === "paid" ? "Collected (Cash)" : "Pending"}</span></div>
                </>
              )}
            </div>
          )}

          {(delivery.payment_method === "online" || delivery.payment_method === "paid") && !isCancelled && (
            <div className="p-4 bg-white border border-line rounded-xl space-y-2">
              <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-2">Payment Details</h3>
              <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Payment</span><span className="font-semibold text-info">Online</span></div>
              <div className="flex justify-between text-[12px]"><span className="text-text-secondary">Cash to Rider</span><span className="font-semibold text-text-primary">₹0</span></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
