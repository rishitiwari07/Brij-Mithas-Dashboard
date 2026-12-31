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
  Layers,
  LayoutGrid,
  Pencil,
  Plus,
  Save,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  getSection5InitAction,
  saveSection5ConfigAction,
  stageSection5ImageUploadAction,
  discardStagedSection5ImageAction,
} from "../section-5-actions";
import {
  emptySection5BannerConfig,
  type Section5BannerConfig,
  type Section5BannerItem,
  type Section5TabRef,
} from "@/lib/section5-banner";

const PAGE = "User App";

function newBannerId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `section5-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  }
}

interface ModalState {
  /** Index being edited, or null when adding a new banner. */
  index: number | null;
  item: Section5BannerItem;
  uploading: boolean;
  error: string | null;
}

/**
 * Section 5 — full-width promotional banners at the very end of the User App
 * home feed. The customer app renders them as an edge-to-edge carousel
 * (dots + optional auto-scroll, same as Section 3). Each banner carries its
 * own tab assignment.
 */
export default function Section5Page() {
  const { canEdit } = usePageAccess(PAGE);

  const [saved, setSaved] = useState<Section5BannerConfig | null>(null);
  const [draft, setDraft] = useState<Section5BannerConfig | null>(null);
  const [tabs, setTabs] = useState<Section5TabRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);
  const [modal, setModal] = useState<ModalState | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const result = await getSection5InitAction();
    if (!result.ok) {
      setLoadError(result.error || "Could not load the configuration.");
      setLoading(false);
      return;
    }
    const initial = result.config ?? emptySection5BannerConfig();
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

  const updateDraft = (updater: (current: Section5BannerConfig) => Section5BannerConfig) => {
    setDraft((prev) => (prev ? updater(prev) : prev));
  };

  const openCreate = () => {
    if (!canEdit) return;
    setModal({
      index: null,
      item: {
        id: newBannerId(),
        imageUrl: "",
        objectKey: null,
        assignAllTabs: true,
        tabIds: [],
      },
      uploading: false,
      error: null,
    });
  };

  const openEdit = (index: number) => {
    if (!canEdit || !draft) return;
    const item = draft.banners[index];
    if (!item) return;
    setModal({ index, item: { ...item, tabIds: [...item.tabIds] }, uploading: false, error: null });
  };

  const stageFile = async (file: File) => {
    if (!modal) return;
    setModal((prev) => (prev ? { ...prev, uploading: true, error: null } : prev));
    const formData = new FormData();
    formData.append("file", file);
    const result = await stageSection5ImageUploadAction(formData);
    if (!result.ok || !result.staged) {
      setModal((prev) =>
        prev
          ? {
              ...prev,
              uploading: false,
              error: result.error || "Image upload failed.",
            }
          : prev
      );
      return;
    }
    // Replacing a session-only staged image: clean it up in R2.
    const previousKey = modal.item.objectKey;
    const wasSaved = Boolean(
      previousKey &&
        saved?.banners.some(
          (b) => b.objectKey === previousKey && b.id === modal.item.id
        )
    );
    if (previousKey && !wasSaved && previousKey !== result.staged!.objectKey) {
      void discardStagedSection5ImageAction(previousKey).catch(() => {});
    }
    setModal((prev) =>
      prev
        ? {
            ...prev,
            uploading: false,
            item: {
              ...prev.item,
              imageUrl: result.staged!.mediaUrl,
              objectKey: result.staged!.objectKey,
            },
          }
        : prev
    );
  };

  const submitModal = () => {
    if (!modal || !draft) return;
    const { index, item } = modal;
    if (!item.imageUrl) {
      setModal((prev) => (prev ? { ...prev, error: "Please upload a banner image." } : prev));
      return;
    }
    if (!item.assignAllTabs && item.tabIds.length === 0) {
      setModal((prev) =>
        prev
          ? {
              ...prev,
              error: "Pick at least one tab, or switch back to all tabs.",
            }
          : prev
      );
      return;
    }
    const normalized: Section5BannerItem = {
      ...item,
      tabIds: item.assignAllTabs ? [] : item.tabIds,
    };
    updateDraft((current) => {
      const banners = [...current.banners];
      if (index === null) {
        banners.push(normalized);
      } else {
        banners[index] = normalized;
      }
      return { ...current, banners };
    });
    setModal(null);
  };

  const removeItem = (index: number) => {
    if (!draft) return;
    const item = draft.banners[index];
    if (!item) return;
    // A session-staged image that was never saved can be discarded; saved
    // images stay in R2 (they may still be referenced by the stored config
    // until the user hits Save Changes).
    const isSaved = saved?.banners.some((b) => b.id === item.id) ?? false;
    if (!isSaved && item.objectKey) {
      void discardStagedSection5ImageAction(item.objectKey).catch(() => {});
    }
    updateDraft((current) => ({
      ...current,
      banners: current.banners.filter((_, i) => i !== index),
    }));
  };

  const move = (index: number, delta: number) => {
    if (!draft) return;
    const target = index + delta;
    if (target < 0 || target >= draft.banners.length) return;
    updateDraft((current) => {
      const banners = [...current.banners];
      const [item] = banners.splice(index, 1);
      banners.splice(target, 0, item);
      return { ...current, banners };
    });
  };

  const save = async () => {
    if (!draft || saving || !canEdit) return;
    if (draft.banners.some((b) => !b.imageUrl)) {
      setSaveError("Every banner needs an image.");
      return;
    }
    if (draft.banners.some((b) => !b.assignAllTabs && b.tabIds.length === 0)) {
      setSaveError(
        "Pick at least one tab for every tab-scoped banner, or switch it to all tabs."
      );
      return;
    }
    setSaving(true);
    setSaveError("");
    const result = await saveSection5ConfigAction(draft);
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

  const tabsLabel = (item: Section5BannerItem) =>
    item.assignAllTabs
      ? "All tabs"
      : item.tabIds.length === 0
        ? "No tabs"
        : item.tabIds
            .map((id) => tabs.find((t) => t.id === id)?.name || "Unnamed tab")
            .join(", ");

  return (
    <DashboardLayout fullWidth>
      <div className="max-w-[1200px]">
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
              Section 5
            </h1>
            <p className="mt-1.5 max-w-[620px] text-sm text-text-secondary">
              Configure the full-width promotional banners at the very end of
              the customer home feed — add multiple banners, assign each to
              tabs, and let the carousel auto-scroll. Images upload with no
              size limit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="soft" size="sm" icon={Plus} onClick={openCreate} disabled={!canEdit}>
              Add Banner
            </Btn>
            {dirty && (
              <Btn variant="ghost" size="sm" icon={Undo2} onClick={load} disabled={saving}>
                Discard Changes
              </Btn>
            )}
            <Btn
              variant="primary"
              size="sm"
              icon={savedFlash ? Check : Save}
              onClick={() => void save()}
              loading={saving}
              disabled={!dirty || !canEdit}
            >
              {savedFlash ? "Saved" : "Save Changes"}
            </Btn>
          </div>
        </div>

        {saveError && (
          <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
            <AlertCircle size={16} className="shrink-0" />
            {saveError}
          </div>
        )}

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-surface3" />
        ) : loadError ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center">
            <AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-500" />
            <p className="text-sm text-text-secondary">{loadError}</p>
            <Btn className="mt-4" variant="soft" icon={Undo2} onClick={load}>
              Retry
            </Btn>
          </div>
        ) : (
          <>
            {/* Auto-scroll: one setting for the whole Section 5 carousel. */}
            <div className="mb-4 rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-text-primary">
                    <Layers size={14} className="text-primary" />
                    Auto Scroll
                  </p>
                  <p className="mt-0.5 text-[12px] text-text-secondary">
                    {draft && draft.banners.length < 2
                      ? "Available once the section has 2+ banners."
                      : "Slides the banners automatically in the customer app."}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((c) => ({
                        ...c,
                        autoSlideEnabled: !c.autoSlideEnabled,
                      }))
                    }
                    disabled={!canEdit || !draft || draft.banners.length < 2}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
                      draft?.autoSlideEnabled ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                    title={
                      draft?.autoSlideEnabled
                        ? "Disable auto scroll"
                        : "Enable auto scroll"
                    }
                    aria-label="Toggle auto scroll"
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        draft?.autoSlideEnabled ? "translate-x-5" : ""
                      }`}
                    />
                  </button>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="section5-interval"
                      className="text-xs font-semibold text-text-secondary"
                    >
                      Every
                    </label>
                    <select
                      id="section5-interval"
                      value={draft?.slideIntervalSeconds ?? 4}
                      disabled={
                        !canEdit || !draft || !draft.autoSlideEnabled || draft.banners.length < 2
                      }
                      onChange={(e) =>
                        updateDraft((c) => ({
                          ...c,
                          slideIntervalSeconds: Number(e.target.value),
                        }))
                      }
                      className="rounded-lg border border-line bg-page px-2.5 py-1.5 text-xs font-bold text-text-primary focus:border-primary focus:outline-none disabled:opacity-50"
                    >
                      {[3, 4, 5, 7, 10, 15].map((s) => (
                        <option key={s} value={s}>
                          {s} sec
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {draft && draft.banners.length === 0 ? (
              <div className="rounded-2xl border border-line bg-white p-10 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface3">
                  <ImageOff size={28} className="text-text-secondary" />
                </div>
                <p className="text-[15px] font-semibold text-text-primary">
                  No banners yet
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-text-secondary">
                  Add one or more full-width banners to showcase offers at the
                  end of the customer home feed.
                </p>
                <Btn className="mt-4" variant="primary" size="sm" icon={Plus} onClick={openCreate} disabled={!canEdit}>
                  Add Banner
                </Btn>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {draft?.banners.map((banner, index) => (
                  <div
                    key={banner.id}
                    className="overflow-hidden rounded-2xl border border-line bg-white"
                  >
                    <div className="relative aspect-[4/1] w-full overflow-hidden bg-surface3">
                      {banner.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={banner.imageUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted">
                          <ImageOff size={24} />
                        </div>
                      )}
                    </div>

                    <div className="p-4">
                      <span className="inline-flex max-w-full truncate rounded-full bg-primary/10 px-2 py-0.5 text-[10.5px] font-bold text-primary">
                        {tabsLabel(banner)}
                      </span>

                      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => move(index, -1)}
                            disabled={index === 0 || !canEdit}
                            className="rounded-lg p-1.5 text-text-secondary transition-colors hover:bg-primary/5 hover:text-primary disabled:opacity-30"
                            title="Move up"
                            aria-label={`Move banner ${index + 1} up`}
                          >
                            <ArrowUp size={16} />
                          </button>
                          <span className="px-1 text-xs font-semibold text-text-secondary">
                            #{index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => move(index, 1)}
                            disabled={index === draft.banners.length - 1 || !canEdit}
                            className="rounded-lg p-1.5 text-text-secondary transition-colors hover:bg-primary/5 hover:text-primary disabled:opacity-30"
                            title="Move down"
                            aria-label={`Move banner ${index + 1} down`}
                          >
                            <ArrowDown size={16} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(index)}
                            disabled={!canEdit}
                            className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-primary/5 hover:text-primary disabled:opacity-50"
                            title="Edit"
                            aria-label={`Edit banner ${index + 1}`}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            disabled={!canEdit}
                            className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            title="Remove"
                            aria-label={`Remove banner ${index + 1}`}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void stageFile(file);
        }}
      />

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
          <div className="mx-4 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-pop">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-text-primary">
                  {modal.index === null ? "Add Banner" : "Edit Banner"}
                </h3>
                <p className="mt-1 text-sm text-text-secondary">
                  Shown full-width at the end of the customer home feed.
                </p>
              </div>
              <button
                onClick={() => setModal(null)}
                className="rounded-lg p-1.5 text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">
                  Banner Image
                </label>
                <div className="relative aspect-[4/1] w-full overflow-hidden rounded-xl border border-line bg-surface3">
                  {modal.item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={modal.item.imageUrl}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted">
                      <ImageOff size={26} />
                    </div>
                  )}
                </div>
                <div className="mt-3">
                  <Btn
                    variant="soft"
                    size="sm"
                    icon={Upload}
                    onClick={() => fileInputRef.current?.click()}
                    loading={modal.uploading}
                    disabled={!canEdit}
                  >
                    {modal.item.imageUrl ? "Replace" : "Upload image"}
                  </Btn>
                </div>
                <p className="mt-1.5 text-xs text-text-secondary">
                  JPG, PNG, WebP or GIF · no size limit · 1600 × 400 recommended.
                </p>
              </div>

              {tabs.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">
                    Display on Tabs
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              item: {
                                ...prev.item,
                                assignAllTabs: !prev.item.assignAllTabs,
                                tabIds: !prev.item.assignAllTabs
                                  ? []
                                  : prev.item.tabIds,
                              },
                            }
                          : prev
                      )
                    }
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
                      modal.item.assignAllTabs
                        ? "border-primary/30 bg-primary/5 text-primary"
                        : "border-line bg-page text-text-secondary"
                    }`}
                  >
                    <span className="font-semibold">
                      {modal.item.assignAllTabs
                        ? "All tabs"
                        : `Selected tabs (${modal.item.tabIds.length})`}
                    </span>
                    <span
                      className={`inline-flex h-5 w-9 rounded-full transition-colors ${
                        modal.item.assignAllTabs ? "bg-primary" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`m-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          modal.item.assignAllTabs ? "translate-x-4" : ""
                        }`}
                      />
                    </span>
                  </button>

                  {!modal.item.assignAllTabs && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tabs.map((tab) => {
                        const assigned = modal.item.tabIds.includes(tab.id);
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() =>
                              setModal((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      item: {
                                        ...prev.item,
                                        tabIds: assigned
                                          ? prev.item.tabIds.filter(
                                              (t) => t !== tab.id
                                            )
                                          : [...prev.item.tabIds, tab.id],
                                      },
                                    }
                                  : prev
                              )
                            }
                            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                              assigned
                                ? "border-primary bg-primary text-white"
                                : "border-line bg-page text-text-secondary hover:border-primary/40"
                            }`}
                          >
                            {tab.name || "Unnamed tab"}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <p className="mt-1.5 text-xs text-text-secondary">
                    {modal.item.assignAllTabs
                      ? "Shows on every tab in the customer app."
                      : "Shows only on the selected tabs."}
                  </p>
                </div>
              )}

              {modal.error && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-600">
                  <AlertCircle size={16} className="shrink-0" />
                  {modal.error}
                </div>
              )}

              <div className="mt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
                >
                  Cancel
                </button>
                <Btn
                  variant="primary"
                  size="sm"
                  icon={Check}
                  onClick={submitModal}
                  loading={modal.uploading}
                  disabled={!canEdit}
                >
                  {modal.index === null ? "Add to list" : "Apply"}
                </Btn>
              </div>
            </div>
          </div>
        </div>
      )}

      {savedFlash && (
        <div className="fixed bottom-5 right-5 z-[80] flex animate-in items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white">
          <CheckCircle2 size={16} />
          Section 5 saved
        </div>
      )}
    </DashboardLayout>
  );
}
