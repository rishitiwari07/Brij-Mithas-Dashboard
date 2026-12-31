"use client";

import { useEffect, useState } from "react";
import { X, Clock, User, CreditCard, Smartphone, MapPin, Wallet, StickyNote, Check, Ban, Bike, Printer } from "lucide-react";
import { type Order, type OrderStatus, STATUS_CONFIG } from "./types";
import { getOrderStatusHistory, type OrderStatusEvent } from "@/app/(app)/orders/actions";

const FLOW: { key: OrderStatus; label: string }[] = [
  { key: "new", label: "New" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "out_for_delivery", label: "Out For Delivery" },
  { key: "delivered", label: "Delivered" },
];

function formatTime(iso: string): string {
  const d = new Date(iso);
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, "0");
  return `${hours}:${mins} ${ampm}`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const day = d.getDate();
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year} ${hours}:${mins} ${ampm}`;
}

function paymentMethodLabel(method: string): string {
  if (method === "cod") return "Pay on Delivery";
  if (method === "online") return "Paid Online";
  if (method === "paid") return "Paid";
  return method;
}

function StatusTimeline({
  status,
  history,
}: {
  status: OrderStatus;
  history: OrderStatusEvent[];
}) {
  const at = new Map(history.map((h) => [h.status, h.created_at]));
  const terminal = status === "cancelled" || status === "rejected";

  if (terminal) {
    return (
      <div className="flex items-center gap-3 p-3 rounded-xl bg-danger-light border border-[#fee2e2]">
        <span className={`px-2 py-0.5 text-[10px] font-semibold rounded ${STATUS_CONFIG[status].bg} ${STATUS_CONFIG[status].text}`}>
          {STATUS_CONFIG[status].label}
        </span>
        <span className="text-[12px] text-danger">
          {at.has(status) ? `at ${formatDateTime(at.get(status)!)}` : ""}
        </span>
      </div>
    );
  }

  const reached = FLOW.reduce((acc, s, i) => (at.has(s.key) || s.key === status ? i : acc), -1);

  return (
    <div className="flex items-start">
      {FLOW.map((step, i) => {
        const done = i < reached;
        const current = i === reached;
        const stamp = at.get(step.key);
        return (
          <div key={step.key} className="flex-1 flex flex-col items-center min-w-0">
            <div className="flex items-center w-full">
              <div className={`h-[2px] flex-1 ${i === 0 ? "opacity-0" : done || current ? "bg-primary" : "bg-line"}`} />
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                  done ? "bg-primary" : current ? "bg-primary ring-4 ring-primary/15" : "bg-line"
                }`}
              >
                {done && <Check className="w-3 h-3 text-white" />}
              </div>
              <div className={`h-[2px] flex-1 ${i === FLOW.length - 1 ? "opacity-0" : done ? "bg-primary" : "bg-line"}`} />
            </div>
            <span className={`mt-1.5 text-[9.5px] text-center leading-tight ${current ? "font-bold text-text-primary" : "text-text-muted"}`}>
              {step.label}
            </span>
            {stamp && <span className="text-[9px] text-text-muted mt-0.5">{formatTime(stamp)}</span>}
          </div>
        );
      })}
    </div>
  );
}

export default function OrderDetailsModal({
  order,
  onClose,
  onStatusChange,
  onPrintBill,
  busy,
}: {
  order: Order | null;
  onClose: () => void;
  onStatusChange?: (status: OrderStatus) => void;
  onPrintBill?: (order: Order) => void;
  busy?: boolean;
}) {
  const [history, setHistory] = useState<{ id: string; events: OrderStatusEvent[] } | null>(null);
  const orderId = order?.id ?? null;
  const orderStatus = order?.status ?? null;

  useEffect(() => {
    if (!orderId) return;
    document.body.style.overflow = "hidden";
    let stale = false;
    // State is only set in the async callback — never in the effect body.
    getOrderStatusHistory(orderId).then((events) => {
      if (!stale) setHistory({ id: orderId, events });
    });
    return () => {
      stale = true;
      document.body.style.overflow = "";
    };
    // Refetches whenever the order advances (orderStatus is a dep).
  }, [orderId, orderStatus]);

  if (!order) return null;

  const events =
    history && history.id === orderId ? history.events : [];

  const st = STATUS_CONFIG[order.status];
  const subtotal = order.items.reduce((sum, i) => sum + i.quantity * i.price, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[520px] max-h-[90vh] flex flex-col animate-in overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider">
          <div>
            <h2 className="text-[16px] font-bold text-text-primary">Order #{order.order_code}</h2>
            <span className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded ${st.bg} ${st.text}`}>{st.label}</span>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover transition-colors">
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <StatusTimeline status={order.status} history={events} />

          <div className="flex items-center gap-4 text-[12px] text-text-secondary">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-text-muted" />
              <span>{formatDateTime(order.created_at)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-text-muted" />
              <span className="capitalize">{order.source}</span>
            </div>
            {order.rider_name && (
              <div className="flex items-center gap-1.5">
                <Bike className="w-3.5 h-3.5 text-text-muted" />
                <span>{order.rider_name}</span>
              </div>
            )}
          </div>

          <div className="p-4 bg-surface-hover rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <User className="w-4 h-4 text-text-muted" />
              <span className="text-[13px] font-semibold text-text-primary">{order.customer_name}</span>
            </div>
            <p className="text-[12px] text-text-secondary mb-1">{order.customer_mobile}</p>
            <span className="inline-block px-2 py-0.5 text-[10px] font-semibold rounded bg-success-light text-success">
              {order.customer_type === "first_order" ? "FIRST ORDER" : `LOYAL CUSTOMER (${order.customer_order_count})`}
            </span>
          </div>

          <div>
            <h3 className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-3">Order Items</h3>
            <div className="space-y-2">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 border-b border-divider last:border-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-semibold text-text-primary w-6 text-center bg-surface-hover rounded py-0.5">{item.quantity}</span>
                    <span className="text-[13px] text-text-primary">{item.name}</span>
                  </div>
                  <span className="text-[13px] font-medium text-text-primary">₹{(item.quantity * item.price).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex justify-between text-[12px] text-text-secondary">
              <span>Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-[12px] text-success">
                <span>Discount</span>
                <span>-₹{order.discount.toFixed(2)}</span>
              </div>
            )}
            {order.delivery_charge > 0 && (
              <div className="flex justify-between text-[12px] text-text-secondary">
                <span>Delivery Charge</span>
                <span>₹{order.delivery_charge.toFixed(2)}</span>
              </div>
            )}
            {order.platform_charge > 0 && (
              <div className="flex justify-between text-[12px] text-text-secondary">
                <span>Platform Charge</span>
                <span>₹{order.platform_charge.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-[14px] font-bold text-text-primary pt-2 border-t border-divider">
              <span>Total</span>
              <span>₹{order.final_total.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 p-3 bg-surface-hover rounded-xl">
            <CreditCard className="w-4 h-4 text-text-muted" />
            <span className="text-[12px] text-text-secondary">Payment:</span>
            <span
              className={`text-[12px] font-semibold ${
                order.payment_method === "cod"
                  ? "text-warning"
                  : order.payment_status === "paid"
                    ? "text-success"
                    : order.payment_status === "failed"
                      ? "text-danger"
                      : "text-warning"
              }`}
            >
              {/* COD is collected at the door — never a "pending" payment. */}
              {order.payment_method === "cod" ? "Pay on Delivery" : order.payment_status}
            </span>
          </div>

          {order.payment_method && (
            <div className="flex items-center gap-2 p-3 bg-surface-hover rounded-xl">
              <Wallet className="w-4 h-4 text-text-muted" />
              <span className="text-[12px] text-text-secondary">Method:</span>
              <span className="text-[12px] font-semibold text-text-primary">
                {paymentMethodLabel(order.payment_method)}
              </span>
            </div>
          )}

          {order.delivery_address && (
            <div className="p-3 bg-surface-hover rounded-xl">
              <div className="flex items-center gap-1.5 mb-1">
                <MapPin className="w-3.5 h-3.5 text-text-muted" />
                <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">Delivery Address</span>
              </div>
              <p className="text-[12px] text-text-primary">{order.delivery_address}</p>
            </div>
          )}

          {order.notes && (
            <div className="p-3 bg-surface-hover rounded-xl">
              <div className="flex items-center gap-1.5 mb-1">
                <StickyNote className="w-3.5 h-3.5 text-text-muted" />
                <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">Notes</span>
              </div>
              <p className="text-[12px] text-text-primary">{order.notes}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-divider flex flex-wrap items-center justify-end gap-3">
          {!!onPrintBill && (
            <button
              type="button"
              onClick={() => onPrintBill(order)}
              className="mr-auto inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print Bill
            </button>
          )}
          {!!onStatusChange && order.status === "new" && (
            <button
              disabled={busy}
              onClick={() => onStatusChange("rejected")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-danger bg-white border border-danger/30 rounded-xl hover:bg-danger-light transition-colors disabled:opacity-50"
            >
              <Ban className="w-3.5 h-3.5" /> Reject
            </button>
          )}
          {!!onStatusChange && (order.status === "preparing" || order.status === "ready") && (
            <button
              disabled={busy}
              onClick={() => onStatusChange("cancelled")}
              className="px-4 py-2 text-[13px] font-semibold text-danger bg-white border border-danger/30 rounded-xl hover:bg-danger-light transition-colors disabled:opacity-50"
            >
              Cancel Order
            </button>
          )}
          {!!onStatusChange && order.status === "new" && (
            <button
              disabled={busy}
              onClick={() => onStatusChange("preparing")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors disabled:opacity-50"
            >
              {busy ? <span aria-hidden="true" className="block h-3.5 w-9 rounded-full skeleton sk-shimmer" /> : <Check className="w-3.5 h-3.5" />} Accept
            </button>
          )}
          {!!onStatusChange && order.status === "preparing" && (
            <button
              disabled={busy}
              onClick={() => onStatusChange("ready")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors disabled:opacity-50"
            >
              {busy ? <span aria-hidden="true" className="block h-3.5 w-9 rounded-full skeleton sk-shimmer" /> : <Check className="w-3.5 h-3.5" />} Mark Ready
            </button>
          )}
          {!!onStatusChange && order.status === "ready" && (
            <button
              disabled={busy}
              onClick={() => onStatusChange("out_for_delivery")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-xl transition-colors disabled:opacity-50"
            >
              {busy ? <span aria-hidden="true" className="block h-3.5 w-9 rounded-full skeleton sk-shimmer" /> : <Bike className="w-3.5 h-3.5" />} Out for Delivery
            </button>
          )}
          {!!onStatusChange && order.status === "out_for_delivery" && (
            <button
              disabled={busy}
              onClick={() => onStatusChange("delivered")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-success rounded-xl hover:bg-[#15803d] transition-colors disabled:opacity-50"
            >
              {busy ? <span aria-hidden="true" className="block h-3.5 w-9 rounded-full skeleton sk-shimmer" /> : <Check className="w-3.5 h-3.5" />} Mark Delivered
            </button>
          )}
          <button onClick={onClose} className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
