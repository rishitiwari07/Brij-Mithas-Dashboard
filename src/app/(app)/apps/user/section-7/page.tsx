"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ImageOff,
  LayoutGrid,
  Plus,
  Save,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  getSection7InitAction,
  saveSection7ConfigAction,
  stageSection7ImageUploadAction,
  discardStagedSection7ImageAction,
  type Section7TabRef,
} from "../section-7-actions";
import {
  emptySection7BannerConfig,
  section7AssignmentError,
  type Section7BannerConfig,
  type Section7BannerItem,
} from "@/lib/section7-banner";
import { cn } from "@/lib/utils";

const PAGE = "User App";

function newBannerId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `section7-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  }
}

/**
 * Section 7 — banners at the very end of each tab's home feed. Every banner is
 * assigned to exactly one tab (single-select pills). It renders only after all
 * other sections of that tab are finished.
 */
export default function Section7Page() {
  const { canEdit } = usePageAccess(PAGE);

  const [saved, setSaved] = useState<Section7BannerConfig | null>(null);
  const [draft, setDraft] = useState<Section7BannerConfig | null>(null);
  const [tabs, setTabs] = useState<Section7TabRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const result = await getSection7InitAction();
    if (!result.ok) {
      setLoadError(result.error || "Could not load the configuration.");
      setLoading(false);
      return;
    }
    const initial = result.config ?? emptySection7BannerConfig();
    setTabs(result.tabs ?? []);
    setSaved(initial);
    setDraft(initial);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dirty = Boolean(
    saved && draft && JSON.stringify(saved) !== JSON.stringify(draft)
  );

  const updateBanner = (
    id: string,
    updater: (item: Section7BannerItem) => Section7BannerItem
  ) =>
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        banners: current.banners.map((banner) =>
          banner.id === id ? updater(banner) : banner
        ),
      };
    });

  const addBanner = () => {
    if (!canEdit) return;
    setDraft((current) => {
      const base = current ?? emptySection7BannerConfig();
      // Tab-specific banners are capped at one per tab; all-tabs banners are
      // independent of that budget.
      const tabSpecific = base.banners.filter((b) => !b.assignAllTabs).length;
      if (tabs.length > 0 && tabSpecific >= tabs.length) {
        setSaveError(
          `You can add at most ${tabs.length} banner${
            tabs.length === 1 ? "" : "s"
          } assigned to a single tab. Toggle All tabs or free a tab first.`
        );
        return current;
      }
      setSaveError("");
      return {
        ...base,
        banners: [
          ...base.banners,
          {
            id: newBannerId(),
            imageUrl: "",
            objectKey: null,
            tabIds: [],
            assignAllTabs: false,
          },
        ],
      };
    });
  };

  const removeBanner = (id: string) => {
    setDraft((current) => {
      if (!current) return current;
      const item = current.banners.find((b) => b.id === id);
      const isSaved = saved?.banners.some((b) => b.id === id) ?? false;
      if (item && !isSaved && item.objectKey) {
        void discardStagedSection7ImageAction(item.objectKey).catch(() => {});
      }
      return {
        ...current,
        banners: current.banners.filter((b) => b.id !== id),
      };
    });
  };

  const move = (index: number, delta: number) => {
    setDraft((current) => {
      if (!current) return current;
      const target = index + delta;
      if (target < 0 || target >= current.banners.length) return current;
      const banners = [...current.banners];
      const [item] = banners.splice(index, 1);
      banners.splice(target, 0, item);
      return { ...current, banners };
    });
  };

  const stageFile = async (id: string, file: File) => {
    setUploading((prev) => ({ ...prev, [id]: true }));
    setSaveError("");
    const formData = new FormData();
    formData.append("file", file);
    const result = await stageSection7ImageUploadAction(formData);
    setUploading((prev) => ({ ...prev, [id]: false }));
    if (!result.ok || !result.staged) {
      setSaveError(result.error || "Image upload failed.");
      return;
    }
    const previousKey =
      draft?.banners.find((b) => b.id === id)?.objectKey ?? null;
    const wasSaved = Boolean(
      previousKey &&
        saved?.banners.some((b) => b.objectKey === previousKey && b.id === id)
    );
    if (previousKey && !wasSaved && previousKey !== result.staged.objectKey) {
      void discardStagedSection7ImageAction(previousKey).catch(() => {});
    }
    updateBanner(id, (item) => ({
      ...item,
      imageUrl: result.staged!.mediaUrl,
      objectKey: result.staged!.objectKey,
    }));
  };

  const save = async () => {
    if (!draft || saving || !canEdit) return;
    if (draft.banners.some((b) => !b.imageUrl)) {
      setSaveError("Every banner needs an image.");
      return;
    }
    if (draft.banners.some((b) => !b.assignAllTabs && b.tabIds.length === 0)) {
      setSaveError("Pick at least one tab for every banner, or choose All tabs.");
      return;
    }
    const assignmentError = section7AssignmentError(draft, tabs.length);
    if (assignmentError) {
      setSaveError(assignmentError);
      return;
    }
    setSaving(true);
    setSaveError("");
    const result = await saveSection7ConfigAction(draft);
    setSaving(false);
    if (!result.ok || !result.config) {
      setSaveError(result.error || "Could not save the configuration.");
      return;
    }
    setSaved(result.config);
    setDraft(result.config);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 3000);
  };

  return (
    <DashboardLayout fullWidth>
      <div className="max-w-[1000px]">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link
              href="/apps/user"
              className="mb-2 inline-flex items-center gap-1.5 text-sm text-text-secondary transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to User App
            </Link>
            <h1 className="flex items-center gap-2 text-2xl font-bold leading-tight tracking-tight text-text-primary sm:text-[28px]">
              <LayoutGrid className="h-6 w-6 text-primary" />
              Section 7
            </h1>
            <p className="mt-1.5 max-w-[640px] text-sm text-text-secondary">
              Banners shown at the very end of each tab&apos;s home feed — after
              every other section. A banner is assigned to one tab or to all
              tabs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {savedFlash && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                <CheckCircle2 size={16} />
                Saved
              </span>
            )}
            {canEdit && (
              <>
                <Btn
                  variant="outline"
                  icon={Plus}
                  onClick={addBanner}
                  disabled={
                    (tabs.length > 0 &&
                      (draft?.banners.filter((b) => !b.assignAllTabs).length ??
                        0) >= tabs.length) ||
                    tabs.length === 0
                  }
                >
                  Add banner
                </Btn>
                <Btn
                  variant="primary"
                  icon={Save}
                  onClick={save}
                  loading={saving}
                  disabled={!dirty}
                >
                  Save changes
                </Btn>
              </>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && uploadTarget) void stageFile(uploadTarget, file);
            e.target.value = "";
          }}
        />

        {loading ? (
          <p className="py-10 text-center text-sm text-muted">Loading…</p>
        ) : loadError ? (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={16} />
            {loadError}
          </div>
        ) : (
          <>
            {saveError && (
              <div className="notice mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                <AlertCircle size={16} />
                {saveError}
              </div>
            )}

            {(draft?.banners.length ?? 0) === 0 ? (
              <div className="rounded-xl border border-dashed border-line p-10 text-center">
                <ImageOff className="mx-auto h-8 w-8 text-muted" />
                <p className="mt-3 text-sm font-semibold text-ink2">
                  No banners yet
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  Add a banner and pick the tab where it should appear at the
                  end of the feed.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {draft?.banners.map((banner, index) => {
                  const activeTabs = tabs.filter((t) =>
                    banner.tabIds.includes(t.id)
                  );
                  return (
                    <div
                      key={banner.id}
                      className="rounded-xl border border-line bg-surface p-3.5"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface2">
                          {banner.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={banner.imageUrl}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageOff className="h-6 w-6 text-muted" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-ink2">
                            Show at the end of
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canEdit}
                              aria-pressed={banner.assignAllTabs}
                              aria-label="Show this banner on all tabs"
                              onClick={() =>
                                updateBanner(banner.id, (item) => ({
                                  ...item,
                                  assignAllTabs: !item.assignAllTabs,
                                  tabIds: item.assignAllTabs ? item.tabIds : [],
                                }))
                              }
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
                                banner.assignAllTabs
                                  ? "bg-brand text-white"
                                  : "border border-line bg-white text-ink2 hover:border-brand/40 hover:text-primary"
                              )}
                            >
                              {banner.assignAllTabs && (
                                <Check size={11} strokeWidth={3} />
                              )}
                              All tabs
                            </button>
                            {!banner.assignAllTabs &&
                              (tabs.length === 0 ? (
                                <span className="text-[12px] text-muted">
                                  No Home Screen Tabs yet — create tabs first.
                                </span>
                              ) : (
                                tabs.map((tab) => {
                                  const active = banner.tabIds.includes(tab.id);
                                  const usedElsewhere =
                                    draft?.banners.some(
                                      (b) =>
                                        !b.assignAllTabs &&
                                        b.id !== banner.id &&
                                        b.tabIds.includes(tab.id)
                                    ) ?? false;
                                  return (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      disabled={!canEdit || usedElsewhere}
                                      aria-pressed={active}
                                      title={
                                        usedElsewhere
                                          ? "Already used by another banner"
                                          : undefined
                                      }
                                      aria-label={`Show this banner on ${tab.name}`}
                                      onClick={() =>
                                        updateBanner(banner.id, (item) => ({
                                          ...item,
                                          tabIds: active
                                            ? item.tabIds.filter(
                                                (id) => id !== tab.id
                                              )
                                            : [...item.tabIds, tab.id],
                                        }))
                                      }
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
                                        active
                                          ? "bg-brand text-white"
                                          : usedElsewhere
                                            ? "border border-line bg-surface2 text-muted"
                                            : "border border-line bg-white text-ink2 hover:border-brand/40 hover:text-primary"
                                      )}
                                    >
                                      {active && (
                                        <Check size={11} strokeWidth={3} />
                                      )}
                                      {tab.name}
                                    </button>
                                  );
                                })
                              ))}
                          </div>
                          {!banner.assignAllTabs && banner.tabIds.length === 0 && (
                            <p className="mt-2 text-[11.5px] text-muted">
                              No tab picked — this banner stays hidden until you
                              assign it.
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              disabled={uploading[banner.id]}
                              onClick={() => {
                                setUploadTarget(banner.id);
                                fileInputRef.current?.click();
                              }}
                              className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-text-secondary transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-50"
                            >
                              <Upload size={14} />
                              {uploading[banner.id] ? "Uploading…" : "Upload"}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!canEdit || index === 0}
                            onClick={() => move(index, -1)}
                            aria-label="Move banner up"
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-40"
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={
                              !canEdit ||
                              index >= (draft?.banners.length ?? 1) - 1
                            }
                            onClick={() => move(index, 1)}
                            aria-label="Move banner down"
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-40"
                          >
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => removeBanner(banner.id)}
                            aria-label="Remove banner"
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-text-secondary transition-colors hover:border-red-300 hover:text-red-600 disabled:opacity-40"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                      {banner.assignAllTabs ? (
                        <p className="mt-2.5 border-t border-line pt-2.5 text-[12px] text-muted">
                          Shows at the end of{" "}
                          <span className="font-semibold text-primary">
                            every tab&apos;s
                          </span>{" "}
                          feed.
                        </p>
                      ) : (
                        activeTabs.length > 0 && (
                          <p className="mt-2.5 border-t border-line pt-2.5 text-[12px] text-muted">
                            Shows at the end of the{" "}
                            <span className="font-semibold text-primary">
                              {activeTabs.map((tab) => tab.name).join(", ")}
                            </span>{" "}
                            {activeTabs.length === 1 ? "tab's" : "tabs'"} feed.
                          </p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex items-center gap-2 text-[12.5px] text-muted">
              <Undo2 size={14} />
              {dirty
                ? "You have unsaved changes."
                : "All changes are saved."}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
