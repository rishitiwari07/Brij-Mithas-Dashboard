"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getRiderDeliveryPaymentAction,
  saveRiderDeliveryPaymentAction,
  type RiderDeliveryPayment,
} from "../settings-actions";
import { ArrowLeft, Save, AlertCircle, Check, IndianRupee } from "lucide-react";

export default function RiderSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [amount, setAmount] = useState("");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getRiderDeliveryPaymentAction();
      if (cancelled) return;
      if (result.ok) {
        const payment: RiderDeliveryPayment | null | undefined = result.payment;
        if (payment) {
          setConfigured(true);
          setAmount(String(payment.amount));
          setActive(payment.active);
        }
      } else {
        setLoadError(result.error || "Failed to load settings.");
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const showMessage = useCallback((msg: string, isError: boolean) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 3000);
  }, []);

  const parsedAmount = Number(amount);
  const amountValid =
    amount.trim() !== "" && Number.isFinite(parsedAmount) && parsedAmount >= 0;

  const handleSave = useCallback(async () => {
    if (!amountValid) {
      showMessage("Enter a valid, non-negative amount.", true);
      return;
    }
    setSaving(true);
    setError(null);
    const result = await saveRiderDeliveryPaymentAction({
      amount: parsedAmount,
      active,
    });
    setSaving(false);
    if (result.ok && result.payment) {
      setConfigured(true);
      setAmount(String(result.payment.amount));
      setActive(result.payment.active);
      setSaved(true);
      showMessage("Delivery payment saved!", false);
      setTimeout(() => setSaved(false), 3000);
    } else {
      showMessage(result.error || "Failed to save delivery payment.", true);
    }
  }, [amountValid, parsedAmount, active, showMessage]);

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <Link
              href="/apps/old-app"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Rider App
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
              App Settings
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Manage Rider App configuration.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || loading || !amountValid}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : saved ? "Saved!" : "Save Changes"}
            </button>
          </div>
        </div>

        {error && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {success && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-green-50 text-green-600 text-sm">
            <Check className="w-4 h-4 shrink-0" />
            {success}
          </div>
        )}
        {loadError && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {loadError}
          </div>
        )}
      </div>

      <div className="max-w-[560px]">
        <div className="bg-white rounded-2xl border border-line p-6">
          <div className="flex items-start justify-between gap-3 mb-1">
            <h3 className="text-[15px] font-semibold text-text-primary">
              Fixed Delivery Payment
            </h3>
            <span
              className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${
                configured
                  ? active
                    ? "bg-green-50 text-green-600 border-green-200"
                    : "bg-slate-100 text-slate-500 border-slate-200"
                  : "bg-amber-50 text-amber-600 border-amber-200"
              }`}
            >
              {configured ? (active ? "Active" : "Inactive") : "Not Configured"}
            </span>
          </div>
          <p className="text-sm text-text-secondary mb-5">
            Flat amount paid to the rider for every completed delivery. Shown in
            the Rider App earnings breakdown and order timeline. When inactive or
            unset, the Rider App shows &quot;Delivery payment not configured&quot;.
          </p>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <span className="block h-3.5 w-40 rounded-full skeleton sk-shimmer" />
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <label
                  htmlFor="delivery-payment-amount"
                  className="block text-[13px] font-semibold text-text-primary mb-1.5"
                >
                  Amount per delivery
                </label>
                <div className="relative">
                  <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary" />
                  <input
                    id="delivery-payment-amount"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 40"
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                </div>
                {amount.trim() !== "" && !amountValid && (
                  <p className="text-xs text-red-600 mt-1.5">
                    Enter a valid, non-negative amount.
                  </p>
                )}
              </div>

              <div>
                <span className="block text-[13px] font-semibold text-text-primary mb-1.5">
                  Status
                </span>
                <div className="inline-flex rounded-xl border border-line bg-surface p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setActive(true)}
                    className={`px-4 py-1.5 text-[13px] font-bold rounded-lg transition-colors ${
                      active
                        ? "bg-white text-text-primary shadow-sm border border-line"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setActive(false)}
                    className={`px-4 py-1.5 text-[13px] font-bold rounded-lg transition-colors ${
                      !active
                        ? "bg-white text-text-primary shadow-sm border border-line"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Inactive
                  </button>
                </div>
                <p className="text-xs text-text-secondary mt-2">
                  Inactive works like unset — riders see the not-configured state.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
