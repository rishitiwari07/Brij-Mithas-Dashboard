"use client";

import { useState, useMemo, useEffect } from "react";
import { X, Tag, Calendar, ChevronDown } from "lucide-react";
import type { Coupon, NewCouponPayload } from "@/types/items";

interface OfferForm {
  title: string;
  code: string;
  type: "percentage" | "flat" | "bogo" | "bulk" | "first-order";
  percentageValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number;
  startDate: string;
  endDate: string;
  totalUsageLimit: number;
  perUserLimit: number;
  description: string;
  bogoBuy: number;
  bogoGet: number;
  bulkMinQty: number;
  bulkDiscountPercent: number;
}

const EMPTY_FORM: OfferForm = {
  title: "",
  code: "",
  type: "percentage",
  percentageValue: 0,
  minOrderAmount: 0,
  maxDiscountAmount: 0,
  startDate: "",
  endDate: "",
  totalUsageLimit: 0,
  perUserLimit: 1,
  description: "",
  bogoBuy: 1,
  bogoGet: 1,
  bulkMinQty: 0,
  bulkDiscountPercent: 0,
};

function formFromCoupon(coupon: Coupon): OfferForm {
  return {
    title: coupon.title,
    code: coupon.code,
    type: coupon.type,
    percentageValue: coupon.value ?? 0,
    minOrderAmount: coupon.min_order ?? 0,
    maxDiscountAmount: coupon.max_discount ?? 0,
    startDate: coupon.start_date ? coupon.start_date.slice(0, 10) : "",
    endDate: coupon.end_date ? coupon.end_date.slice(0, 10) : "",
    totalUsageLimit: coupon.usage_limit ?? 0,
    perUserLimit: coupon.per_user_limit ?? 1,
    description: coupon.description ?? "",
    bogoBuy: coupon.bogo_buy ?? 1,
    bogoGet: coupon.bogo_get ?? 1,
    bulkMinQty: coupon.bulk_min_qty ?? 0,
    bulkDiscountPercent: coupon.bulk_discount_percent ?? 0,
  };
}

export default function CreateOfferModal({
  open,
  onClose,
  onCreate,
  editingCoupon,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (coupon: NewCouponPayload, id?: string) => Promise<void> | void;
  editingCoupon?: Coupon | null;
}) {
  if (!open) return null;
  return (
    <CreateOfferModalInner
      key={editingCoupon?.id || "new"}
      onClose={onClose}
      onCreate={onCreate}
      editingCoupon={editingCoupon ?? null}
    />
  );
}

function CreateOfferModalInner({
  onClose,
  onCreate,
  editingCoupon,
}: {
  onClose: () => void;
  onCreate: (coupon: NewCouponPayload, id?: string) => Promise<void> | void;
  editingCoupon: Coupon | null;
}) {
  const isEditing = !!editingCoupon;
  const [form, setForm] = useState<OfferForm>(
    editingCoupon ? formFromCoupon(editingCoupon) : { ...EMPTY_FORM }
  );
  const [errors, setErrors] = useState<Partial<Record<keyof OfferForm, string>>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const isFormValid = useMemo(() => {
    return form.title.trim() !== "" && form.code.trim() !== "";
  }, [form.title, form.code]);

  function update<K extends keyof OfferForm>(key: K, value: OfferForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  }

  function validate(): boolean {
    const e: Partial<Record<keyof OfferForm, string>> = {};
    if (!form.title.trim()) e.title = "Offer title is required";
    if (!form.code.trim()) e.code = "Coupon code is required";
    if (
      (form.type === "percentage" || form.type === "flat" || form.type === "first-order") &&
      form.percentageValue <= 0
    ) {
      e.percentageValue = "Value must be greater than 0";
    }
    if (form.type === "bulk" && form.bulkDiscountPercent <= 0) {
      e.bulkDiscountPercent = "Discount percentage must be greater than 0";
    }
    if (form.type === "bulk" && form.bulkMinQty < 1) {
      e.bulkMinQty = "Minimum quantity must be at least 1";
    }
    if (form.startDate && form.endDate && form.startDate > form.endDate) {
      e.endDate = "End date cannot be before start date";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (saving || !validate()) return;

    const payload: NewCouponPayload = {
      title: form.title.trim(),
      code: form.code.trim().toUpperCase(),
      type: form.type,
      start_date: form.startDate || undefined,
      end_date: form.endDate || undefined,
      usage_limit: form.totalUsageLimit,
      per_user_limit: form.perUserLimit,
      description: form.description || undefined,
    };

    switch (form.type) {
      case "percentage":
        payload.value = form.percentageValue;
        payload.min_order = form.minOrderAmount;
        payload.max_discount = form.maxDiscountAmount;
        break;
      case "flat":
        payload.value = form.percentageValue;
        payload.min_order = form.minOrderAmount;
        break;
      case "bogo":
        payload.bogo_buy = form.bogoBuy;
        payload.bogo_get = form.bogoGet;
        payload.min_order = form.minOrderAmount;
        break;
      case "bulk":
        payload.bulk_min_qty = form.bulkMinQty;
        payload.bulk_discount_percent = form.bulkDiscountPercent;
        payload.min_order = form.minOrderAmount;
        break;
      case "first-order":
        payload.value = form.percentageValue;
        payload.min_order = form.minOrderAmount;
        payload.per_user_limit = form.perUserLimit;
        break;
    }

    setSaving(true);
    setSubmitError("");
    try {
      await onCreate(payload, editingCoupon?.id);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not save offer."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in"
        onClick={onClose}
      />

      <div
        className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[470px] flex flex-col animate-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-divider shrink-0">
          <h2 className="text-[18px] font-bold text-text-primary">
            {isEditing ? "Edit Offer" : "Create New Offer"}
          </h2>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-hover transition-colors mt-0.5">
            <X className="w-5 h-5 text-text-muted" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="px-6 py-6 space-y-6">
            {submitError && (
              <div className="rounded-xl border border-danger/30 bg-danger-light px-3.5 py-2.5 text-[12px] font-semibold text-danger">
                {submitError}
              </div>
            )}
            {/* Offer Title */}
            <div>
              <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Offer Title</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => update("title", e.target.value)}
                placeholder="e.g. Festival Special Discount"
                className={`w-full h-[40px] px-3.5 text-[13px] bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted ${errors.title ? "border-primary" : "border-line"}`}
              />
              {errors.title && <p className="mt-1 text-[11px] text-primary">{errors.title}</p>}
            </div>

            {/* Code & Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Coupon Code</label>
                <div className="relative">
                  <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => update("code", e.target.value)}
                    placeholder="FEST50"
                    className={`w-full h-[40px] pl-10 pr-3.5 text-[13px] bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted ${errors.code ? "border-primary" : "border-line"}`}
                  />
                </div>
                {errors.code && <p className="mt-1 text-[11px] text-primary">{errors.code}</p>}
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Offer Type</label>
                <div className="relative">
                  <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                  <select
                    value={form.type}
                    onChange={(e) => update("type", e.target.value as OfferForm["type"])}
                    className="w-full h-[40px] pl-3.5 pr-9 text-[13px] font-medium bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all cursor-pointer appearance-none text-text-primary"
                  >
                    <option value="percentage">Percentage Discount</option>
                    <option value="flat">Flat Discount</option>
                    <option value="bogo">BOGO (Buy 1 Get 1)</option>
                    <option value="bulk">Bulk Discount</option>
                    <option value="first-order">First Order</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Conditional fields */}
            {form.type === "percentage" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Percentage (%)</label>
                    <input type="number" min="0" value={form.percentageValue} onChange={(e) => update("percentageValue", parseFloat(e.target.value) || 0)} placeholder="0" className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Min Order (₹)</label>
                    <input type="number" min="0" value={form.minOrderAmount} onChange={(e) => update("minOrderAmount", parseFloat(e.target.value) || 0)} placeholder="0" className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Max Discount (₹)</label>
                  <input type="number" min="0" value={form.maxDiscountAmount} onChange={(e) => update("maxDiscountAmount", parseFloat(e.target.value) || 0)} placeholder="0 = no limit" className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
                </div>
              </div>
            )}

            {form.type === "flat" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Discount (₹)</label>
                  <input type="number" min="0" value={form.percentageValue} onChange={(e) => update("percentageValue", parseFloat(e.target.value) || 0)} placeholder="0" className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Min Order (₹)</label>
                  <input type="number" min="0" value={form.minOrderAmount} onChange={(e) => update("minOrderAmount", parseFloat(e.target.value) || 0)} placeholder="0" className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
                </div>
              </div>
            )}

            {form.type === "bogo" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Buy Qty</label>
                    <input type="number" min="1" value={form.bogoBuy} onChange={(e) => update("bogoBuy", parseInt(e.target.value) || 1)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Get Qty</label>
                    <input type="number" min="1" value={form.bogoGet} onChange={(e) => update("bogoGet", parseInt(e.target.value) || 1)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Min Order (₹)</label>
                  <input type="number" min="0" value={form.minOrderAmount} onChange={(e) => update("minOrderAmount", parseFloat(e.target.value) || 0)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                </div>
              </div>
            )}

            {form.type === "bulk" && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Min Qty</label>
                  <input type="number" min="0" value={form.bulkMinQty} onChange={(e) => update("bulkMinQty", parseInt(e.target.value) || 0)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Discount (%)</label>
                  <input type="number" min="0" value={form.bulkDiscountPercent} onChange={(e) => update("bulkDiscountPercent", parseFloat(e.target.value) || 0)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                </div>
              </div>
            )}

            {form.type === "first-order" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Discount (₹)</label>
                  <input type="number" min="0" value={form.percentageValue} onChange={(e) => update("percentageValue", parseFloat(e.target.value) || 0)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Per User Limit</label>
                  <input type="number" min="1" value={form.perUserLimit} onChange={(e) => update("perUserLimit", parseInt(e.target.value) || 1)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                </div>
              </div>
            )}

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Start Date</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input type="date" value={form.startDate} onChange={(e) => update("startDate", e.target.value)} className="w-full h-[40px] pl-10 pr-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">End Date</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input type="date" value={form.endDate} onChange={(e) => update("endDate", e.target.value)} className={`w-full h-[40px] pl-10 pr-3.5 text-[13px] bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all ${errors.endDate ? "border-primary" : "border-line"}`} />
                </div>
                {errors.endDate && <p className="mt-1 text-[11px] text-primary">{errors.endDate}</p>}
              </div>
            </div>

            {/* Usage Limits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Total Usage Limit</label>
                <input type="number" min="0" value={form.totalUsageLimit} onChange={(e) => update("totalUsageLimit", parseInt(e.target.value) || 0)} placeholder="0 = unlimited" className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted" />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Per User Limit</label>
                <input type="number" min="1" value={form.perUserLimit} onChange={(e) => update("perUserLimit", parseInt(e.target.value) || 1)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Short Description</label>
              <textarea
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
                placeholder="Briefly describe this offer..."
                rows={3}
                className="w-full px-3.5 py-2.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted resize-none"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-5 border-t border-divider shrink-0 bg-white">
          <button onClick={onClose} disabled={saving} className="px-5 py-2.5 text-[13px] font-semibold text-text-secondary border border-line rounded-full hover:bg-surface-hover transition-colors disabled:opacity-50">
            Cancel
          </button>
          <button
            onClick={() => void handleSubmit()}
            disabled={!isFormValid || saving}
            className={`px-6 py-2.5 text-[13px] font-bold text-white rounded-full transition-all active:scale-[0.98] ${
              isFormValid && !saving
                ? "bg-brand hover:shadow-lg hover:shadow-primary/25"
                : "bg-line2 cursor-not-allowed"
            }`}
          >
            {saving ? "Saving..." : isEditing ? "Save Changes" : "Launch Offer"}
          </button>
        </div>
      </div>
    </div>
  );
}
