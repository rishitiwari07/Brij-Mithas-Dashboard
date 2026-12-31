"use client";

import { Clock, ChevronRight, Printer } from "lucide-react";
import { type Order, STATUS_CONFIG } from "./types";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const day = d.getDate();
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const month = months[d.getMonth()];
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${month}, ${hours}:${mins} ${ampm}`;
}

function customerBadge(type: Order["customer_type"], count: number) {
  if (type === "first_order") {
    return (
      <span className="inline-block px-2 py-0.5 text-[10px] font-semibold rounded bg-info-light text-info">
        FIRST ORDER
      </span>
    );
  }
  return (
    <span className="inline-block px-2 py-0.5 text-[10px] font-semibold rounded bg-success-light text-success">
      LOYAL CUSTOMER ({count})
    </span>
  );
}

export default function OrderCard({
  order,
  onDetails,
  onPrintBill,
  onStatusChange,
  busy,
}: {
  order: Order;
  onDetails: (order: Order) => void;
  onPrintBill?: (order: Order) => void;
  onStatusChange?: (order: Order, status: Order["status"]) => void;
  busy?: boolean;
}) {
  const st = STATUS_CONFIG[order.status];
  const visibleItems = order.items.slice(0, 2);
  const remaining = order.items.length - visibleItems.length;
  const payment =
    order.payment_method === "cod" ? "COD" : order.payment_method ? "Paid" : null;

  return (
    <div className="bg-white rounded-2xl border border-line shadow-sm flex flex-col h-full">
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-bold text-text-primary">#{order.order_code}</span>
            <span className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded ${st.bg} ${st.text}`}>{st.label}</span>
          </div>
          <div className="flex items-center gap-1 text-text-muted shrink-0">
            <Clock className="w-3 h-3" />
            <span className="text-[11px]">{formatDateTime(order.created_at)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-text-primary truncate">{order.customer_name}</p>
            <p className="text-[11px] text-text-muted">{order.customer_mobile}</p>
            {order.rider_name && (
              <p className="text-[11px] text-text-muted truncate">Rider: {order.rider_name}</p>
            )}
          </div>
          {payment && (
            <span className={`shrink-0 px-2 py-0.5 text-[10px] font-semibold rounded ${payment === "COD" ? "bg-warning-light text-warning" : "bg-success-light text-success"}`}>
              {payment}
            </span>
          )}
        </div>

        <div className="mb-2">{customerBadge(order.customer_type, order.customer_order_count)}</div>

        <div className="text-right mb-1">
          <span className="text-[16px] font-bold text-text-primary">₹{order.final_total.toFixed(2)}</span>
        </div>
      </div>

      <div className="px-4 pb-3 flex-1">
        <div className="space-y-1.5">
          {visibleItems.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[12px] font-semibold text-text-primary w-5 text-right shrink-0">{item.quantity}</span>
                <span className="text-[12px] text-text-secondary truncate">{item.name}</span>
              </div>
              <span className="text-[12px] font-medium text-text-primary shrink-0">₹{(item.quantity * item.price).toFixed(2)}</span>
            </div>
          ))}
          {remaining > 0 && (
            <p className="text-[11px] text-primary font-medium pl-7">+ {remaining} more item{remaining > 1 ? "s" : ""}</p>
          )}
        </div>
      </div>

      {!!onStatusChange && order.status === "new" && (
        <div className="px-4 pb-2 flex gap-2">
          <button
            disabled={busy}
            onClick={() => onStatusChange(order, "rejected")}
            className="flex-1 py-2 text-[12px] font-semibold text-danger bg-white border border-danger/30 rounded-xl hover:bg-danger-light transition-colors disabled:opacity-50"
          >
            Reject
          </button>
          <button
            disabled={busy}
            onClick={() => onStatusChange(order, "preparing")}
            className="flex-1 py-2 text-[12px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors disabled:opacity-50"
          >
            Accept
          </button>
        </div>
      )}

      <div className="px-4 pb-4 flex items-center gap-2">
        <button
          onClick={() => onDetails(order)}
          className="flex-1 flex items-center justify-between px-4 py-2.5 text-[12px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors"
        >
          <span>DETAILS</span>
          <ChevronRight className="w-4 h-4" />
        </button>
        {!!onPrintBill && (
          <button
            type="button"
            onClick={() => onPrintBill(order)}
            title="Print Order Bill"
            aria-label={`Print bill for order ${order.order_code}`}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-[12px] font-semibold border border-line bg-white text-text-primary hover:bg-surface-hover rounded-xl transition-colors shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>BILL</span>
          </button>
        )}
      </div>
    </div>
  );
}
