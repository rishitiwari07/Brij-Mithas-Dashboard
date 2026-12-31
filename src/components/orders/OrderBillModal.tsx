"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { Printer, X } from "lucide-react";
import type { Order } from "./types";

const BUSINESS_PROFILE = {
  name: "BRIJ MITHAS",
  phone: "7417081333",
  gstin: "09AAYFG7069B1ZV",
  fssai: "22723301000256",
};

type PaperWidth = "58mm" | "80mm";

function formatReceiptDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const months = [
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
    "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
  ];
  const month = months[d.getMonth()];
  const day = d.getDate();
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, "0");
  return `${month} ${day}, ${hours}:${mins} ${ampm}`;
}

function formatPaymentLabel(order: Order): string {
  const method = (order.payment_method ?? "").toLowerCase();
  if (method === "cod") return "COD";
  if (method === "online") return "ONLINE";
  if (order.payment_status === "paid") return "PAID";
  return method ? method.toUpperCase() : "PENDING";
}

function formatSpacedOtp(code: string): string {
  return code.trim().split("").join(" ");
}

function formatItemLabel(item: Order["items"][number]): string {
  const base = item.name.trim().toUpperCase();
  if (!Array.isArray(item.options) || item.options.length === 0) return base;
  const opts = item.options
    .map((o) => (o?.label || o?.name || "").trim())
    .filter(Boolean);
  return opts.length > 0 ? `${base} (${opts.join(", ").toUpperCase()})` : base;
}

export default function OrderBillModal({
  order,
  onClose,
}: {
  order: Order | null;
  onClose: () => void;
}) {
  const [paperWidth, setPaperWidth] = useState<PaperWidth>("80mm");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const receiptRef = useRef<HTMLDivElement>(null);

  const qrTargetUrl = useMemo(() => {
    if (!order) return "";
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const params = new URLSearchParams({
      search: order.order_code,
      status: "all",
    });
    return `${origin}/orders?${params.toString()}`;
  }, [order]);

  useEffect(() => {
    if (!order || !qrTargetUrl) return;
    let cancelled = false;
    QRCode.toDataURL(qrTargetUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [order, qrTargetUrl]);

  if (!order) return null;

  const formattedDate = formatReceiptDate(order.created_at);
  const paymentLabel = formatPaymentLabel(order);
  const otp = (order.verification_code ?? "").trim();

  function handlePrint() {
    if (!receiptRef.current) return;
    const html = receiptRef.current.innerHTML;
    const widthMm = paperWidth === "58mm" ? "58mm" : "80mm";

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Order ${order?.order_code ?? ""}</title>
  <style>
    @page {
      size: ${widthMm} auto;
      margin: 2mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: "Inter", "Helvetica Neue", Arial, sans-serif;
      width: 100%;
    }
    .receipt {
      width: 100%;
      max-width: ${widthMm};
      margin: 0 auto;
      padding: 4mm 2mm;
      color: #000000;
    }
    .center { text-align: center; }
    .brand { font-size: 18px; font-weight: 900; letter-spacing: 0.04em; margin: 0 0 4px; }
    .meta { font-size: 11px; font-weight: 700; line-height: 1.5; margin: 0; }
    .order-meta { font-size: 12px; font-weight: 800; line-height: 1.5; margin: 8px 0 0; }
    .solid-thick { border: 0; border-top: 2px solid #000; margin: 8px 0; }
    .solid-thin { border: 0; border-top: 1px solid #000; margin: 6px 0; }
    .dashed { border: 0; border-top: 1.5px dashed #000; margin: 10px 0; }
    .dotted-row { border-bottom: 1px dotted #9ca3af; padding: 6px 0; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .th { font-size: 11.5px; font-weight: 800; letter-spacing: 0.03em; }
    .item-name { font-size: 12px; font-weight: 800; line-height: 1.3; flex: 1; word-break: break-word; }
    .item-qty { font-size: 12px; font-weight: 700; min-width: 24px; text-align: right; }
    .otp-label { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; margin: 4px 0; }
    .otp-value { font-size: 26px; font-weight: 900; letter-spacing: 0.18em; margin: 2px 0 4px; }
    .payment { font-size: 12.5px; font-weight: 800; margin: 6px 0 10px; }
    .qr-wrap { display: flex; justify-content: center; margin: 6px 0; }
    .qr-wrap img { width: 132px; height: 132px; display: block; }
    .scan-label { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; margin: 6px 0 10px; }
    .thanks { font-size: 12px; font-weight: 700; letter-spacing: 0.04em; margin: 8px 0 0; }
  </style>
</head>
<body>
  <div class="receipt">${html}</div>
</body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1000);
    };

    const img = doc.querySelector("img");
    if (img && !img.complete) {
      img.onload = triggerPrint;
      img.onerror = triggerPrint;
    } else {
      setTimeout(triggerPrint, 100);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[6px]"
        onClick={onClose}
      />

      <div className="relative bg-white rounded-2xl border border-line shadow-modal w-full max-w-[440px] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-divider flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold text-text-primary">
              Order Bill Preview
            </h2>
            <p className="text-[11px] text-text-muted">
              Thermal receipt format for #{order.order_code}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-[11px] font-semibold">
              {(["58mm", "80mm"] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPaperWidth(size)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    paperWidth === size
                      ? "bg-white text-ink shadow-xs"
                      : "text-text-muted hover:text-ink"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-text-muted hover:bg-surface-hover hover:text-text-primary transition-colors"
              aria-label="Close bill preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#F3F4F6] p-5 flex justify-center">
          <div
            ref={receiptRef}
            className="bg-white text-black shadow-sm border border-[#E5E7EB] px-5 py-6"
            style={{
              width: paperWidth === "58mm" ? "240px" : "302px",
              fontFamily: '"Inter", "Helvetica Neue", Arial, sans-serif',
            }}
          >
            <div className="center text-center">
              <p className="brand text-[20px] font-black tracking-wide leading-tight">
                {BUSINESS_PROFILE.name}
              </p>
              <p className="meta text-[11.5px] font-bold mt-1 leading-snug">
                PH: {BUSINESS_PROFILE.phone}
              </p>
              <p className="meta text-[11.5px] font-bold leading-snug">
                GSTIN: {BUSINESS_PROFILE.gstin}
              </p>
              <p className="meta text-[11.5px] font-bold leading-snug">
                FSSAI: {BUSINESS_PROFILE.fssai}
              </p>

              <p className="order-meta text-[12.5px] font-extrabold mt-3 leading-snug">
                ORDER ID: {order.order_code}
              </p>
              {formattedDate && (
                <p className="order-meta text-[12px] font-extrabold leading-snug">
                  DATE: {formattedDate}
                </p>
              )}
            </div>

            <hr className="solid-thick border-0 border-t-2 border-black my-3" />

            <div className="row flex items-center justify-between">
              <span className="th text-[12px] font-extrabold tracking-wide">
                ITEM
              </span>
              <span className="th text-[12px] font-extrabold tracking-wide">
                QTY
              </span>
            </div>

            <hr className="solid-thin border-0 border-t border-black my-2" />

            <div>
              {order.items.map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  className="row dotted-row flex items-start justify-between gap-3 py-2 border-b border-dotted border-gray-300"
                >
                  <span className="item-name text-[12.5px] font-extrabold leading-snug flex-1 break-words">
                    {formatItemLabel(item)}
                  </span>
                  <span className="item-qty text-[12.5px] font-bold min-w-[24px] text-right">
                    {item.quantity}
                  </span>
                </div>
              ))}
            </div>

            <hr className="solid-thick border-0 border-t-2 border-black my-3" />
            <hr className="dashed border-0 border-t-[1.5px] border-dashed border-black my-3" />

            {otp && (
              <>
                <div className="center text-center">
                  <p className="otp-label text-[11px] font-extrabold tracking-[0.16em]">
                    PICKUP OTP
                  </p>
                  <p className="otp-value text-[26px] font-black tracking-[0.18em] mt-1">
                    {formatSpacedOtp(otp)}
                  </p>
                </div>
                <hr className="dashed border-0 border-t-[1.5px] border-dashed border-black my-3" />
              </>
            )}

            <div className="center text-center">
              <p className="payment text-[13px] font-extrabold">
                Payment: {paymentLabel}
              </p>

              {qrDataUrl && (
                <div className="qr-wrap flex justify-center my-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt={`QR code for order ${order.order_code}`}
                    className="w-[136px] h-[136px] block"
                  />
                </div>
              )}

              <p className="scan-label text-[10.5px] font-extrabold tracking-[0.08em]">
                SCAN TO OPEN THIS ORDER
              </p>
              <p className="thanks text-[12.5px] font-bold tracking-[0.04em] mt-3">
                THANK YOU! VISIT AGAIN
              </p>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-divider flex items-center justify-end gap-2.5 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-primary rounded-xl hover:opacity-95 transition-opacity"
          >
            <Printer className="w-4 h-4" />
            Print Bill
          </button>
        </div>
      </div>
    </div>
  );
}
