"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getHomeHeadingsAction,
  saveHomeHeadingAction,
  type HomeHeading,
} from "../headings-actions";
import { ArrowLeft, Save, AlertCircle, Check, Heading } from "lucide-react";

export default function HomeHeadingsPage() {
  const [headings, setHeadings] = useState<HomeHeading[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyHeadings = useCallback((rows: HomeHeading[]) => {
    setHeadings(rows);
    setDrafts(Object.fromEntries(rows.map((h) => [h.id, h.heading])));
  }, []);

  const loadHeadings = useCallback(async () => {
    const result = await getHomeHeadingsAction();
    if (result.ok && result.headings) {
      applyHeadings(result.headings);
    }
    setLoading(false);
  }, [applyHeadings]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getHomeHeadingsAction();
      if (cancelled) return;
      if (result.ok && result.headings) {
        applyHeadings(result.headings);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyHeadings]);

  const updateDraft = useCallback((id: string, heading: string) => {
    setDrafts((prev) => ({ ...prev, [id]: heading }));
    setError(null);
    setSavedId(null);
  }, []);

  const handleSave = useCallback(
    async (id: string) => {
      const heading = drafts[id];
      if (heading == null) return;
      setSavingId(id);
      setError(null);
      const result = await saveHomeHeadingAction(id, heading);
      setSavingId(null);
      if (result.ok && result.heading) {
        const saved = result.heading;
        setHeadings((prev) => prev.map((h) => (h.id === id ? saved : h)));
        setDrafts((prev) => ({ ...prev, [id]: saved.heading }));
        setSavedId(id);
        setTimeout(() => setSavedId((cur) => (cur === id ? null : cur)), 3000);
        await loadHeadings();
      } else {
        setError(result.error || "Failed to save heading.");
      }
    },
    [drafts, loadHeadings]
  );

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div>
          <Link
            href="/apps/user"
            className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to User App
          </Link>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
            Home Screen Headings
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Manage headings displayed across the customer home screen.
          </p>
        </div>

        {error && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
      </div>

      <div className="max-w-[720px] flex flex-col gap-4">
        {loading ? (
          <div className="bg-white rounded-2xl border border-line p-6 animate-pulse">
            <div className="h-4 w-40 bg-surface rounded mb-4" />
            <div className="h-10 w-full bg-surface rounded-lg" />
          </div>
        ) : headings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-line p-6 text-sm text-text-secondary">
            No headings configured yet.
          </div>
        ) : (
          headings.map((row) => {
            const draft = drafts[row.id] ?? row.heading;
            const dirty = draft !== row.heading;
            return (
              <div
                key={row.id}
                className="bg-white rounded-2xl border border-line p-6"
              >
                <div className="flex items-center gap-2 mb-4">
                  <div className="p-2 bg-primary/5 rounded-lg">
                    <Heading className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-text-primary">
                      Display Heading
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Section:{" "}
                      <code className="px-1.5 py-0.5 bg-surface rounded text-[11px] font-medium">
                        {row.section_key}
                      </code>
                    </p>
                  </div>
                </div>

                <label className="block mb-4">
                  <span className="sr-only">Heading text</span>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => updateDraft(row.id, e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-white text-text-primary focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all"
                    placeholder="Heading text"
                  />
                </label>

                <div className="flex items-center justify-end">
                  <button
                    onClick={() => handleSave(row.id)}
                    disabled={savingId === row.id || !dirty}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none"
                  >
                    {savedId === row.id ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {savingId === row.id
                      ? "Saving..."
                      : savedId === row.id
                        ? "Saved!"
                        : "Save"}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </DashboardLayout>
  );
}
