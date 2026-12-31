"use client";

import { useState, useRef, useEffect } from "react";
import { Tag, MoreHorizontal, Pencil, Trash2, Copy } from "lucide-react";
import { EmptyState } from "@/components/ui/States";
import type { Coupon } from "@/types/items";

function formatValue(coupon: Coupon): string {
  switch (coupon.type) {
    case "percentage":
      return `${coupon.value}%`;
    case "flat":
      return `₹${coupon.value}`;
    case "bogo":
      return `Buy ${coupon.bogo_buy} Get ${coupon.bogo_get}`;
    case "bulk":
      return `${coupon.bulk_discount_percent}% off`;
    case "first-order":
      return `₹${coupon.value}`;
    default:
      return `${coupon.value}`;
  }
}

export default function OffersTable({
  offers,
  onToggleActive,
  onEdit,
  onDelete,
  onDuplicate,
}: {
  offers: Coupon[];
  /** Omitted for a `view`-only member: the switch then only shows status. */
  onToggleActive?: (id: string) => void;
  onEdit?: (coupon: Coupon) => void;
  onDelete?: (coupon: Coupon) => void;
  onDuplicate?: (coupon: Coupon) => void;
}) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    if (openMenu) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openMenu]);

  function typeBadge(type: Coupon["type"]) {
    const map: Record<string, { label: string; cls: string }> = {
      percentage: { label: "% Discount", cls: "bg-primary/10 text-primary" },
      flat: { label: "Flat", cls: "tone-orange" },
      bogo: { label: "BOGO", cls: "tone-green" },
      bulk: { label: "Bulk", cls: "tone-blue" },
      "first-order": { label: "First Order", cls: "tone-purple" },
    };
    const { label, cls } = map[type] || { label: type, cls: "tone-gray" };
    return (
      <span className={`inline-flex px-2.5 py-1 text-[11px] font-semibold rounded-full ${cls}`}>
        {label}
      </span>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-line overflow-hidden">
      {/* Table Header */}
      <div className="grid grid-cols-[1fr_100px_100px_100px_100px_80px_48px] gap-3 px-5 py-3 bg-surface3 border-b border-divider text-[11px] font-semibold text-text-muted uppercase tracking-wider">
        <span>Offer</span>
        <span>Type</span>
        <span>Value</span>
        <span>Usage</span>
        <span>Valid Until</span>
        <span className="text-center">Status</span>
        <span />
      </div>

      {/* Rows */}
      {offers.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No offers found"
          description="Try a different search or filter"
        />
      ) : (
        offers.map((offer) => (
          <div
            key={offer.id}
            className="grid grid-cols-[1fr_100px_100px_100px_100px_80px_48px] gap-3 px-5 py-4 border-b border-divider items-center hover:bg-surface3 transition-colors"
          >
            {/* Offer info */}
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-text-primary truncate">
                {offer.title}
              </p>
              <p className="text-[11px] text-text-muted mt-0.5 font-mono">
                {offer.code}
              </p>
            </div>

            {/* Type */}
            <span>{typeBadge(offer.type)}</span>

            {/* Value */}
            <span className="text-[13px] font-semibold text-text-primary">
              {formatValue(offer)}
            </span>

            {/* Usage */}
            <span className="text-[12px] text-text-secondary">
              {offer.usage_count}
              <span className="text-text-muted"> / {offer.usage_limit || "∞"}</span>
            </span>

            {/* Valid Until */}
            <span className="text-[12px] text-text-secondary">
              {offer.end_date || "—"}
            </span>

            {/* Status toggle */}
            <div className="flex justify-center">
              {onToggleActive ? (
                <button
                  onClick={() => onToggleActive(offer.id)}
                  className={`relative inline-flex h-[22px] w-[40px] items-center rounded-full transition-all duration-300 ${
                    offer.is_active ? "bg-primary" : "bg-line2"
                  }`}
                >
                  <span
                    className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-md transition-all duration-300 ${
                      offer.is_active ? "translate-x-[20px]" : "translate-x-[2px]"
                    }`}
                  />
                </button>
              ) : (
                <span
                  role="img"
                  aria-label={offer.is_active ? "Active" : "Inactive"}
                  className={`relative inline-flex h-[22px] w-[40px] items-center rounded-full opacity-70 ${
                    offer.is_active ? "bg-primary" : "bg-line2"
                  }`}
                >
                  <span
                    className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-md transition-all duration-300 ${
                      offer.is_active ? "translate-x-[20px]" : "translate-x-[2px]"
                    }`}
                  />
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="relative flex justify-end" ref={openMenu === offer.id ? menuRef : undefined}>
              <button
                onClick={() => setOpenMenu(openMenu === offer.id ? null : offer.id)}
                className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors"
              >
                <MoreHorizontal className="w-4 h-4 text-text-muted" />
              </button>
              {openMenu === offer.id && (
                <div className="absolute right-0 top-full mt-1 w-[160px] bg-white border border-line rounded-xl shadow-pop py-1.5 z-50 animate-in">
                  {onEdit && (
                    <button
                      onClick={() => { onEdit(offer); setOpenMenu(null); }}
                      className="flex items-center gap-2 w-full px-3.5 py-2.5 text-[12px] font-medium text-text-secondary hover:bg-surface3 hover:text-ink transition-colors rounded-lg mx-0.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                  {onDuplicate && (
                    <button
                      onClick={() => { onDuplicate(offer); setOpenMenu(null); }}
                      className="flex items-center gap-2 w-full px-3.5 py-2.5 text-[12px] font-medium text-text-secondary hover:bg-surface3 hover:text-ink transition-colors rounded-lg mx-0.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplicate
                    </button>
                  )}
                  {onDelete && (
                    <button
                      onClick={() => { onDelete(offer); setOpenMenu(null); }}
                      className="flex items-center gap-2 w-full px-3.5 py-2.5 text-[12px] font-medium text-danger hover:bg-danger-light transition-colors rounded-lg mx-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
