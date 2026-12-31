"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Plus,
  Save,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { Btn } from "@/components/ui/Btn";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  getSearchSuggestionsAction,
  saveSearchSuggestionsAction,
} from "@/app/(app)/apps/user/search-suggestions-actions";
import { normalizeSearchSuggestionsConfig } from "@/lib/search-suggestions";

const PAGE = "User App";

/**
 * "Search Suggestions" on the Hero Section page: the restaurant adds any
 * number of short texts that appear in the customer app's search bar after
 * "Search for", each wrapped in automatic double quotes.
 */
export default function SearchSuggestionsPanel({
  onDraftChange,
}: {
  /** Reports the live draft so the Hero Section preview shows it. */
  onDraftChange?: (suggestions: string[]) => void;
} = {}) {
  const { canEdit } = usePageAccess(PAGE);

  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const result = await getSearchSuggestionsAction();
    if (!result.ok) {
      setLoadError(result.error || "Could not load the search suggestions.");
      setLoading(false);
      return;
    }
    const initial = result.config?.suggestions ?? [];
    setSaved(initial);
    setDraft(initial);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  const onDraftChangeRef = useRef(onDraftChange);
  useEffect(() => {
    onDraftChangeRef.current = onDraftChange;
  }, [onDraftChange]);
  useEffect(() => {
    onDraftChangeRef.current?.(draft);
  }, [draft]);

  const addSuggestion = () => {
    const text = input.trim();
    if (!text) return;
    const next = normalizeSearchSuggestionsConfig({ suggestions: [...draft, text] })
      .suggestions;
    setDraft(next);
    setInput("");
  };

  const removeSuggestion = (index: number) => {
    setDraft((prev) => prev.filter((_, i) => i !== index));
  };

  const save = async () => {
    if (saving || !canEdit) return;
    setSaving(true);
    setSaveError("");
    const result = await saveSearchSuggestionsAction({ suggestions: draft });
    setSaving(false);
    if (!result.ok || !result.config) {
      setSaveError(result.error || "Could not save the search suggestions.");
      return;
    }
    setSaved(result.config.suggestions);
    setDraft(result.config.suggestions);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 3000);
  };

  return (
    <div className="bg-white rounded-2xl border border-line p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-text-primary flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Search Suggestions
          </h3>
          <p className="text-sm text-text-secondary mt-1">
            Text shown in the customer search bar after “Search for” — each gets
            automatic double quotes, e.g. Search for ‘coffee’, ‘biryani’? Add
            as many as you like.
          </p>
        </div>
        {dirty && (
          <Btn variant="ghost" size="sm" icon={Undo2} onClick={load} disabled={saving}>
            Discard
          </Btn>
        )}
      </div>

      {saveError && (
        <div className="notice mb-3 flex items-center gap-2 rounded-xl tint-red px-3 py-2.5 text-[13px] font-medium">
          <AlertCircle size={15} className="shrink-0" />
          {saveError}
        </div>
      )}

      {loading ? (
        <div className="h-20 animate-pulse rounded-xl bg-surface3" />
      ) : loadError ? (
        <div className="rounded-xl border border-line p-4 text-center">
          <p className="text-sm text-text-secondary mb-3">{loadError}</p>
          <Btn variant="soft" size="sm" icon={Undo2} onClick={load}>
            Retry
          </Btn>
        </div>
      ) : (
        <>
          {draft.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {draft.map((text, index) => (
                <span
                  key={`${text}-${index}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary/5 border border-primary/15 px-3 py-1.5 text-[13px] font-medium text-ink"
                >
                  “{text}”
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={`Remove ${text}`}
                      onClick={() => removeSuggestion(index)}
                      className="text-text-secondary hover:text-danger transition-colors"
                    >
                      <X size={13} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              maxLength={40}
              disabled={!canEdit}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSuggestion();
                }
              }}
              placeholder="e.g. coffee, biryani, Coke"
              className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60"
            />
            <Btn
              variant="soft"
              size="sm"
              icon={Plus}
              onClick={addSuggestion}
              disabled={!canEdit || !input.trim()}
            >
              Add
            </Btn>
            <Btn
              variant="primary"
              size="sm"
              icon={savedFlash ? Check : Save}
              onClick={() => void save()}
              loading={saving}
              disabled={!dirty || !canEdit}
            >
              {savedFlash ? "Saved" : "Save"}
            </Btn>
          </div>
        </>
      )}
    </div>
  );
}
