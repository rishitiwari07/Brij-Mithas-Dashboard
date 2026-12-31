"use client";

import { CheckCircle2, Save, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageSkeleton } from "@/components/ui/loading";
import { usePageAccess } from "@/components/PermissionsProvider";
import { DEFAULT_LIMITS, type LimitsConfig } from "../limits-shared";
import { getLimitsAction, saveLimitsAction } from "../limits-actions";

const PAGE = "User App";

export default function LimitsPage() {
  const { canEdit } = usePageAccess(PAGE);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const [config, setConfig] = useState<LimitsConfig>(DEFAULT_LIMITS);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getLimitsAction();
      if (!cancelled) {
        if (result.ok && result.config) setConfig(result.config);
        else setError(result.error ?? "Could not load the limits.");
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    if (!canEdit || saving) return;
    const maxQuantityPerItem = Math.max(
      1,
      Math.min(99, Math.round(config.maxQuantityPerItem || 1))
    );
    const codMaxAmount = Math.max(0, Math.round(config.codMaxAmount || 0));
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const result = await saveLimitsAction({
        maxQuantityPerItem,
        codMaxAmount,
        codEnabled: config.codEnabled,
      });
      if (result.ok && result.config) {
        setConfig(result.config);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        setError(result.error ?? "Could not save the limits.");
      }
    } catch {
      setError("Could not save the limits. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout fullWidth>
        <PageSkeleton variant="form" />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout fullWidth>
      <PageHeader
        title="Limits"
        description="Order-level caps: maximum quantity per product, and when Cash on Delivery stops being available."
        actions={
          canEdit ? (
            <Btn icon={saved ? CheckCircle2 : Save} onClick={save} loading={saving}>
              {saved ? "Saved" : "Save limits"}
            </Btn>
          ) : undefined
        }
      />

      {error && (
        <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          <XCircle size={16} className="shrink-0" />
          {error}
        </div>
      )}

      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
        <Card className="p-5 sm:p-6">
        <div className="space-y-10">
          {/* Max quantity per product */}
          <section>
            <h3 className="text-[15px] font-semibold text-text-primary">
              Maximum quantity per product
            </h3>
            <p className="mt-1 text-sm text-text-secondary">
              The most units a customer can add of any single product to the
              cart. Applies to every product on the menu.
            </p>
            <input
              type="number"
              min={1}
              max={99}
              disabled={!canEdit}
              value={config.maxQuantityPerItem}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxQuantityPerItem: Number(e.target.value),
                }))
              }
              className="mt-3 w-32 rounded-xl border border-line bg-page px-3 py-2 text-sm font-semibold text-ink outline-none transition-colors focus:border-primary disabled:opacity-50"
            />
          </section>

          {/* COD threshold */}
          <section className="border-t border-line pt-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-semibold text-text-primary">
                  Cash on Delivery
                </h3>
                <p className="mt-1 text-sm text-text-secondary">
                  Offered only for orders up to this amount; above it the
                  customer must pay online.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.codEnabled}
                disabled={!canEdit}
                onClick={() =>
                  setConfig((prev) => ({ ...prev, codEnabled: !prev.codEnabled }))
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                  config.codEnabled ? "bg-brand" : "bg-line"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    config.codEnabled ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
            </div>
            {config.codEnabled && (
              <div className="mt-4">
                <label className="block text-xs font-bold uppercase tracking-wide text-text-secondary">
                  COD up to (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={config.codMaxAmount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      codMaxAmount: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 w-40 rounded-xl border border-line bg-page px-3 py-2 text-sm font-semibold text-ink outline-none transition-colors focus:border-primary disabled:opacity-50"
                />
              </div>
            )}
          </section>
        </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
