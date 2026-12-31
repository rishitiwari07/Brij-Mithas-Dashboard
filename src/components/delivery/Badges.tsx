"use client";

import { type DeliveryStatus, type PaymentType, DELIVERY_STATUS_CONFIG } from "./types";

export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const cfg =
    DELIVERY_STATUS_CONFIG[status] ??
    { label: status, bg: "bg-surface3", text: "text-text-secondary" };
  return (
    <span className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded ${cfg.bg} ${cfg.text}`}>
      {cfg.label}
    </span>
  );
}

export function PaymentBadge({ method, status }: { method: PaymentType; status: string }) {
  if (method === "online") {
    return <span className="text-[11px] font-medium text-info">Paid Online</span>;
  }
  if (status === "delivered") {
    return <span className="text-[11px] font-medium text-success">Cash Collected</span>;
  }
  return <span className="text-[11px] font-medium text-warning">Cash to Collect</span>;
}
