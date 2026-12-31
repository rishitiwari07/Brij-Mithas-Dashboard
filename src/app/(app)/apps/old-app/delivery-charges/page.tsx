"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getCustomerDeliveryChargeAction,
  saveCustomerDeliveryChargeAction,
  type DeliveryChargeMode,
  type CustomerDeliveryCharge,
} from "../delivery-charges-actions";
import { ArrowLeft, Save, AlertCircle, Check, IndianRupee } from "lucide-react";

const MODES: {
  mode: DeliveryChargeMode;
  label: string;
  description: string;
}[] = [
  {
    mode: "free",
    label: "Free Delivery",
    description: "No delivery charge on any order.",
  },
  {
    mode: "fixed",
    label: "Fixed Charge",
    description: "Charge the same delivery fee on every eligible order.",
  },
  {
    mode: "free_above",
    label: "Free Delivery Above",
    description:
      "Charge delivery below the threshold and make delivery free when the order reaches the configured amount.",
  },
];

export default function DeliveryChargesPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [mode, setMode] = useState<DeliveryChargeMode>("fixed");
  const [charge, setCharge] = useState("");
  const [freeAbove, setFreeAbove] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getCustomerDeliveryChargeAction();
      if (cancelled) return;
      if (result.ok) {
        const config: CustomerDeliveryCharge | null | undefined =
          result.config;
        if (config) {
          setConfigured(true);
          setMode(config.mode);
          if (config.mode !== "free") setCharge(String(config.charge));
          if (config.mode === "free_above")
            setFreeAbove(String(config.freeAbove));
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

  const needsCharge = mode === "fixed" || mode === "free_above";
  const parsedCharge = Number(charge);
  const chargeValid =
    !needsCharge ||
    (charge.trim() !== "" && Number.isFinite(parsedCharge) && parsedCharge >= 0);
  const parsedFreeAbove = Number(freeAbove);
  const freeAboveValid =
    mode !== "free_above" ||
    (freeAbove.trim() !== "" &&
      Number.isFinite(parsedFreeAbove) &&
      parsedFreeAbove >= 0);
  const valid = chargeValid && freeAboveValid;

  const handleSave = useCallback(async () => {
    if (!valid) {
      showMessage("Enter valid, non-negative amounts.", true);
      return;
    }
    setSaving(true);
    setError(null);
    const result = await saveCustomerDeliveryChargeAction({
      mode,
      charge: needsCharge ? parsedCharge : undefined,
      freeAbove: mode === "free_above" ? parsedFreeAbove : undefined,
    });
    setSaving(false);
    if (result.ok && result.config) {
      const config = result.config;
      setConfigured(true);
      setMode(config.mode);
      setSaved(true);
      showMessage("Delivery charges saved!", false);
      setTimeout(() => setSaved(false), 3000);
    } else {
      showMessage(result.error || "Failed to save delivery charges.", true);
    }
  }, [
    valid,
    mode,
    needsCharge,
    parsedCharge,
    parsedFreeAbove,
    showMessage,
  ]);

  const rupeeInput = (
    id: string,
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    invalid: boolean
  ) => (
    <div className="relative">
      <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary" />
      <input
        id={id}
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
      />
      {value.trim() !== "" && invalid && (
        <p className="text-xs text-red-600 mt-1.5">
          Enter a valid, non-negative amount.
        </p>
      )}
    </div>
  );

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
              Delivery Charges
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Configure how delivery charges are applied to customer orders.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || loading || !valid}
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
              Customer delivery charge
            </h3>
            <span
              className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${
                configured
                  ? "bg-green-50 text-green-600 border-green-200"
                  : "bg-amber-50 text-amber-600 border-amber-200"
              }`}
            >
              {configured ? "Active" : "Not Configured"}
            </span>
          </div>
          <p className="text-sm text-text-secondary mb-5">
            Applies to the customer order total in the User App. Separate from
            the rider&apos;s fixed delivery payment.
          </p>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <span className="block h-3.5 w-40 rounded-full skeleton sk-shimmer" />
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <span className="block text-[13px] font-semibold text-text-primary mb-2">
                  Delivery charge mode
                </span>
                <div className="flex flex-col gap-2.5">
                  {MODES.map((option) => {
                    const selected = mode === option.mode;
                    return (
                      <button
                        key={option.mode}
                        type="button"
                        onClick={() => setMode(option.mode)}
                        className={`w-full text-left rounded-xl border p-4 flex items-start gap-3 transition-colors ${
                          selected
                            ? "border-primary bg-primary/5 ring-2 ring-primary/15"
                            : "border-line bg-white hover:border-primary/30"
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                            selected
                              ? "border-primary"
                              : "border-[#c9c9c9]"
                          }`}
                        >
                          {selected && (
                            <span className="w-2 h-2 rounded-full bg-primary" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-text-primary">
                            {option.label}
                          </span>
                          <span className="block text-sm text-text-secondary leading-relaxed mt-0.5">
                            {option.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {needsCharge && (
                <div>
                  <label
                    htmlFor="delivery-charge"
                    className="block text-[13px] font-semibold text-text-primary mb-1.5"
                  >
                    Delivery Charge (₹)
                  </label>
                  {rupeeInput(
                    "delivery-charge",
                    charge,
                    setCharge,
                    "e.g. 30",
                    !chargeValid
                  )}
                </div>
              )}

              {mode === "free_above" && (
                <div>
                  <label
                    htmlFor="free-delivery-above"
                    className="block text-[13px] font-semibold text-text-primary mb-1.5"
                  >
                    Free Delivery Above (₹)
                  </label>
                  {rupeeInput(
                    "free-delivery-above",
                    freeAbove,
                    setFreeAbove,
                    "e.g. 499",
                    !freeAboveValid
                  )}
                  <p className="text-xs text-text-secondary mt-1.5">
                    Example: charge ₹30, free above ₹499 — orders below ₹499
                    pay ₹30, orders at or above ₹499 get FREE delivery.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
