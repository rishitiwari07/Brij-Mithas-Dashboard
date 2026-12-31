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
import { cn } from "@/lib/utils";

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
  }, [valid, mode, needsCharge, parsedCharge, parsedFreeAbove, showMessage]);

  const rupeeInput = (
    id: string,
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    invalid: boolean,
    disabled: boolean,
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
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 disabled:cursor-not-allowed"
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
              href="/apps/user"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to User App
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
              Delivery Charges
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Configure how delivery charges are applied to customer orders.
            </p>
            {!loading && configured && (
              <p className="text-xs text-text-secondary mt-2">
                Current setting:{" "}
                {mode === "free"
                  ? "Free delivery on every order"
                  : mode === "fixed"
                    ? `Fixed charge of ₹${parsedCharge || 0}`
                    : `₹${parsedCharge || 0} delivery, free above ₹${parsedFreeAbove || 0}`}
              </p>
            )}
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

      {loading ? (
        <div className="py-12 text-center text-sm text-text-secondary">
          Loading delivery charges…
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {MODES.map(({ mode: m, label, description }) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "text-left rounded-2xl border p-5 transition-all duration-200",
                  active
                    ? "border-primary bg-primary/5 ring-2 ring-primary/15"
                    : "border-line bg-white hover:border-primary/40",
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[14px] font-bold text-text-primary">
                    {label}
                  </span>
                  <span
                    className={cn(
                      "h-4 w-4 rounded-full border-2 transition-colors",
                      active ? "border-primary bg-primary" : "border-text-secondary/40",
                    )}
                  />
                </div>
                <p className="text-[12.5px] leading-relaxed text-text-secondary">
                  {description}
                </p>
                {(m === "fixed" || m === "free_above") && (
                  <div className="mt-4 space-y-3">
                    <div>
                      <label
                        htmlFor={`charge-${m}`}
                        className="block text-[12px] font-semibold text-text-secondary mb-1.5"
                      >
                        Delivery charge (₹)
                      </label>
                      {rupeeInput(
                        `charge-${m}`,
                        charge,
                        setCharge,
                        "e.g. 29",
                        chargeValid === false,
                        !active,
                      )}
                    </div>
                    {m === "free_above" && (
                      <div>
                        <label
                          htmlFor="free-above"
                          className="block text-[12px] font-semibold text-text-secondary mb-1.5"
                        >
                          Free delivery above order value (₹)
                        </label>
                        {rupeeInput(
                          "free-above",
                          freeAbove,
                          setFreeAbove,
                          "e.g. 299",
                          freeAboveValid === false,
                          !active,
                        )}
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
