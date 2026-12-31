"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getRiderPaymentAction,
  saveRiderPaymentAction,
  type RiderPaymentConfig,
  type RiderPaymentMode,
} from "../rider-payment-actions";
import { ArrowLeft, Save, AlertCircle, Check, IndianRupee } from "lucide-react";
import { cn } from "@/lib/utils";

const MODES: { mode: RiderPaymentMode; label: string; description: string }[] = [
  {
    mode: "fixed",
    label: "Fixed per Delivery",
    description: "The rider earns the same fixed amount on every delivery.",
  },
  {
    mode: "percent",
    label: "Percentage of Order",
    description: "The rider earns a percentage of the order value.",
  },
  {
    mode: "salary",
    label: "Salary",
    description: "The rider is paid a fixed salary (per day) instead of per delivery.",
  },
];

export default function RiderPaymentPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [mode, setMode] = useState<RiderPaymentMode>("fixed");
  const [fixedAmount, setFixedAmount] = useState("");
  const [percent, setPercent] = useState("");
  const [salary, setSalary] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getRiderPaymentAction();
      if (cancelled) return;
      if (result.ok) {
        const config: RiderPaymentConfig | null | undefined = result.config;
        if (config) {
          setConfigured(true);
          setMode(config.mode);
          if (config.mode === "fixed") setFixedAmount(String(config.fixedAmount));
          if (config.mode === "percent") setPercent(String(config.percent));
          if (config.mode === "salary") setSalary(String(config.salary));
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

  const parsedFixed = Number(fixedAmount);
  const fixedValid =
    mode !== "fixed" ||
    (fixedAmount.trim() !== "" && Number.isFinite(parsedFixed) && parsedFixed >= 0);
  const parsedPercent = Number(percent);
  const percentValid =
    mode !== "percent" ||
    (percent.trim() !== "" &&
      Number.isFinite(parsedPercent) &&
      parsedPercent >= 0 &&
      parsedPercent <= 100);
  const parsedSalary = Number(salary);
  const salaryValid =
    mode !== "salary" ||
    (salary.trim() !== "" && Number.isFinite(parsedSalary) && parsedSalary >= 0);
  const valid = fixedValid && percentValid && salaryValid;

  const handleSave = useCallback(async () => {
    if (!valid) {
      showMessage("Enter valid, non-negative values.", true);
      return;
    }
    setSaving(true);
    setError(null);
    const result = await saveRiderPaymentAction({
      mode,
      fixedAmount: mode === "fixed" ? parsedFixed : undefined,
      percent: mode === "percent" ? parsedPercent : undefined,
      salary: mode === "salary" ? parsedSalary : undefined,
    });
    setSaving(false);
    if (result.ok && result.config) {
      const config = result.config;
      setConfigured(true);
      setMode(config.mode);
      if (config.mode === "fixed") setFixedAmount(String(config.fixedAmount));
      if (config.mode === "percent") setPercent(String(config.percent));
      if (config.mode === "salary") setSalary(String(config.salary));
      setSaved(true);
      showMessage("Rider payment saved!", false);
      setTimeout(() => setSaved(false), 3000);
    } else {
      showMessage(result.error || "Failed to save rider payment.", true);
    }
  }, [valid, mode, parsedFixed, parsedPercent, parsedSalary, showMessage]);

  const moneyInput = (
    id: string,
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    invalid: boolean,
    unit: string,
  ) => (
    <div className="relative">
      <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary" />
      <input
        id={id}
        type="number"
        min={0}
        step={unit === "%" ? 0.5 : 1}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-12 py-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
      />
      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-text-secondary">
        {unit}
      </span>
      {value.trim() !== "" && invalid && (
        <p className="text-xs text-red-600 mt-1.5">Enter a valid, non-negative value.</p>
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
              Rider Payment
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Configure how much a rider earns per delivery.
            </p>
            {!loading && configured && (
              <p className="text-xs text-text-secondary mt-2">
                Current:{" "}
                {mode === "fixed"
                  ? `₹${parsedFixed || 0} per delivery`
                  : mode === "percent"
                    ? `${parsedPercent || 0}% of order`
                    : `₹${parsedSalary || 0} salary`}
              </p>
            )}
            {!loading && !configured && (
              <p className="text-xs text-text-secondary mt-2">
                Not configured yet — choose a payment mode and save.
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
          Loading rider payment…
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
                  <span className="text-[14px] font-bold text-text-primary">{label}</span>
                  <span
                    className={cn(
                      "h-4 w-4 rounded-full border-2 transition-colors",
                      active ? "border-primary bg-primary" : "border-text-secondary/40",
                    )}
                  />
                </div>
                <p className="text-[12.5px] leading-relaxed text-text-secondary">{description}</p>
                <div className="mt-4">
                  {m === "fixed" &&
                    moneyInput(
                      "fixed-amount",
                      fixedAmount,
                      setFixedAmount,
                      "e.g. 40",
                      fixedValid === false,
                      "₹",
                    )}
                  {m === "percent" &&
                    moneyInput(
                      "pay-percent",
                      percent,
                      setPercent,
                      "e.g. 10",
                      percentValid === false,
                      "%",
                    )}
                  {m === "salary" &&
                    moneyInput(
                      "pay-salary",
                      salary,
                      setSalary,
                      "e.g. 500 / day",
                      salaryValid === false,
                      "₹",
                    )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
