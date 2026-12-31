"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getTaxesAction,
  saveTaxesAction,
  type TaxesConfig,
} from "../taxes-actions";
import { ArrowLeft, Save, AlertCircle, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export default function TaxesPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [rate, setRate] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getTaxesAction();
      if (cancelled) return;
      if (result.ok) {
        const config: TaxesConfig | null | undefined = result.config;
        if (config) {
          setConfigured(true);
          setEnabled(config.enabled);
          if (config.enabled) setRate(String(config.ratePercent));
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

  const parsedRate = Number(rate);
  const rateValid =
    !enabled ||
    (rate.trim() !== "" && Number.isFinite(parsedRate) && parsedRate >= 0 && parsedRate <= 100);
  const valid = rateValid;

  const handleSave = useCallback(async () => {
    if (!valid) {
      showMessage("Enter a valid tax percentage between 0 and 100.", true);
      return;
    }
    setSaving(true);
    setError(null);
    const result = await saveTaxesAction({
      enabled,
      ratePercent: enabled ? parsedRate : undefined,
    });
    setSaving(false);
    if (result.ok && result.config) {
      const config = result.config;
      setConfigured(true);
      setEnabled(config.enabled);
      if (config.enabled) setRate(String(config.ratePercent));
      setSaved(true);
      showMessage("Taxes saved!", false);
      setTimeout(() => setSaved(false), 3000);
    } else {
      showMessage(result.error || "Failed to save taxes.", true);
    }
  }, [valid, enabled, parsedRate, showMessage]);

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
              Taxes
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Configure the tax percentage applied to customer orders.
            </p>
            {!loading && configured && (
              <p className="text-xs text-text-secondary mt-2">
                Current setting:{" "}
                {enabled ? `${parsedRate || 0}% tax on orders` : "Taxes are off"}
              </p>
            )}
            {!loading && !configured && (
              <p className="text-xs text-text-secondary mt-2">
                Not configured yet — the customer app currently uses its
                built-in default (5%). Save a setting to control it here.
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
          Loading taxes…
        </div>
      ) : (
        <div className="max-w-[560px] rounded-2xl border border-line bg-white p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[14px] font-bold text-text-primary">
                Tax on orders
              </p>
              <p className="text-[12.5px] text-text-secondary mt-0.5">
                {enabled
                  ? "Apply the configured percentage to the order total."
                  : "No tax is charged on customer orders."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled((v) => !v)}
              className={cn(
                "relative h-7 w-12 rounded-full transition-colors duration-200 shrink-0",
                enabled ? "bg-primary" : "bg-line",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all duration-200",
                  enabled ? "left-[22px]" : "left-0.5",
                )}
              />
            </button>
          </div>

          {enabled && (
            <div className="mt-5">
              <label
                htmlFor="tax-rate"
                className="block text-[12px] font-semibold text-text-secondary mb-1.5"
              >
                Tax percentage (%)
              </label>
              <div className="relative">
                <input
                  id="tax-rate"
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  inputMode="decimal"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full pl-4 pr-4 py-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </div>
              {rate.trim() !== "" && !rateValid && (
                <p className="text-xs text-red-600 mt-1.5">
                  Enter a percentage between 0 and 100.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
