"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  deletePromotionalBannerAction,
  getSection3SettingsAction,
  listPromotionalBannerTabsAction,
  listPromotionalBannersAction,
  reorderPromotionalBannersAction,
  savePromotionalBannerAction,
  saveSection3SettingsAction,
  togglePromotionalBannerAction,
  type PromotionalBanner,
  type PromotionalBannerTab,
} from "../promotional-banner-actions";
import { validateMediaFile } from "@/lib/home-banners-shared";
import type { Section3Settings } from "@/lib/section-3-shared";
import { TabIcon } from "@/components/apps/TabIcon";
import {
  AlertCircle,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";

interface FormState {
  id: string | null;
  isActive: boolean;
  assignAllTabs: boolean;
  tabIds: string[];
  file: File | null;
  previewUrl: string;
}

const EMPTY_FORM: FormState = {
  id: null,
  isActive: true,
  assignAllTabs: true,
  tabIds: [],
  file: null,
  previewUrl: "",
};

function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    let url = "";
    try {
      url = URL.createObjectURL(file);
    } catch {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export default function PromotionalBannersPage() {
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [tabs, setTabs] = useState<PromotionalBannerTab[]>([]);
  const [settings, setSettings] = useState<Section3Settings>({
    autoSlideEnabled: true,
    slideIntervalSeconds: 4,
  });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromotionalBanner | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showMessage = (text: string, isError: boolean) => {
    setMessage({ text, isError });
    window.setTimeout(() => setMessage(null), 4000);
  };

  const retry = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [result, tabsResult, settingsResult] = await Promise.all([
      listPromotionalBannersAction(),
      listPromotionalBannerTabsAction(),
      getSection3SettingsAction(),
    ]);
    if (result.ok && result.banners) {
      setBanners(result.banners);
    } else {
      setLoadError(result.error || "Failed to load promotional banners.");
    }
    if (tabsResult.ok && tabsResult.tabs) setTabs(tabsResult.tabs);
    if (settingsResult.ok && settingsResult.settings) {
      setSettings(settingsResult.settings);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [result, tabsResult, settingsResult] = await Promise.all([
        listPromotionalBannersAction(),
        listPromotionalBannerTabsAction(),
        getSection3SettingsAction(),
      ]);
      if (cancelled) return;
      if (result.ok && result.banners) {
        setBanners(result.banners);
      } else {
        setLoadError(result.error || "Failed to load promotional banners.");
      }
      if (tabsResult.ok && tabsResult.tabs) setTabs(tabsResult.tabs);
      if (settingsResult.ok && settingsResult.settings) {
        setSettings(settingsResult.settings);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveSettings = async (next: Section3Settings) => {
    setSettingsSaving(true);
    const result = await saveSection3SettingsAction(next);
    setSettingsSaving(false);
    if (result.ok && result.settings) {
      setSettings(result.settings);
      showMessage("Auto-scroll settings saved.", false);
    } else {
      showMessage(result.error || "Failed to save the settings.", true);
    }
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (banner: PromotionalBanner) => {
    setForm({
      id: banner.id,
      isActive: banner.is_active,
      assignAllTabs: banner.assign_all_tabs !== false,
      tabIds: Array.isArray(banner.tab_ids) ? [...banner.tab_ids] : [],
      file: null,
      previewUrl: banner.image_url,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const onFileSelected = async (file: File) => {
    const err = validateMediaFile(file);
    if (err || file.type === "image/gif") {
      setFormError(
        err || "GIF files are not supported for promotional banners. Use JPG, PNG or WebP."
      );
      return;
    }
    setFormError(null);
    const dims = await readImageDimensions(file);
    if (!dims) {
      setFormError("Could not read the image. Try a JPG, PNG or WebP file.");
      return;
    }
    setForm((prev) => ({
      ...prev,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.file && !form.id) {
      setFormError("Please upload a banner image.");
      return;
    }
    if (form.file && validateMediaFile(form.file)) {
      setFormError(validateMediaFile(form.file)!);
      return;
    }

    setSaving(true);
    const formData = new FormData();
    if (form.id) formData.append("id", form.id);
    formData.append("is_active", String(form.isActive));
    formData.append("assign_all_tabs", String(form.assignAllTabs));
    if (!form.assignAllTabs) {
      formData.append("tab_ids", JSON.stringify(form.tabIds));
    }
    if (!form.assignAllTabs && form.tabIds.length === 0) {
      setFormError("Pick at least one tab, or switch back to all tabs.");
      setSaving(false);
      return;
    }
    if (form.file) {
      formData.append("file", form.file);
      const dims = await readImageDimensions(form.file);
      if (dims) {
        formData.append("width", String(dims.width));
        formData.append("height", String(dims.height));
      }
    }

    const result = await savePromotionalBannerAction(formData);
    setSaving(false);

    if (result.ok && result.banner) {
      setFormOpen(false);
      showMessage(form.id ? "Banner updated." : "Banner created.", false);
      await retry();
    } else {
      setFormError(result.error || "Failed to save the banner. Please retry.");
    }
  };

  const handleToggle = async (banner: PromotionalBanner) => {
    const result = await togglePromotionalBannerAction(banner.id, !banner.is_active);
    if (result.ok) {
      setBanners((prev) =>
        prev.map((b) => (b.id === banner.id ? { ...b, is_active: !banner.is_active } : b))
      );
    } else {
      showMessage(result.error || "Failed to update the banner.", true);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await deletePromotionalBannerAction(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (result.ok) {
      showMessage("Banner deleted.", false);
      await retry();
    } else {
      showMessage(result.error || "Failed to delete the banner.", true);
    }
  };

  const move = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= banners.length) return;
    const next = [...banners];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setBanners(next);
    const result = await reorderPromotionalBannersAction(next.map((b) => b.id));
    if (!result.ok) {
      showMessage(result.error || "Failed to reorder the banners.", true);
      await retry();
    }
  };

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div>
            <Link
              href="/apps/user"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to User App
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
              Section 3
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Manage promotional offers displayed in the customer app.
            </p>
          </div>

          <button
            onClick={openCreate}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Add Banner
          </button>
        </div>

        {message && (
          <div
            className={`notice flex items-center gap-2 px-4 py-3 rounded-xl text-sm ${
              message.isError
                ? "bg-red-50 text-red-600"
                : "bg-green-50 text-green-600"
            }`}
          >
            {message.isError ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 shrink-0" />
            )}
            {message.text}
          </div>
        )}

        {/* Auto-scroll: one setting for the whole Section 3 carousel. */}
        <div className="bg-white rounded-2xl border border-line p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-primary" />
                Auto Scroll
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Slides the banners automatically in the customer app.
                {settingsSaving ? " Saving…" : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  void handleSaveSettings({
                    ...settings,
                    autoSlideEnabled: !settings.autoSlideEnabled,
                  })
                }
                disabled={settingsSaving}
                className={`relative inline-flex items-center h-6 w-11 rounded-full transition-colors ${
                  settings.autoSlideEnabled ? "bg-emerald-500" : "bg-slate-300"
                } disabled:opacity-50`}
                title={
                  settings.autoSlideEnabled
                    ? "Disable auto scroll"
                    : "Enable auto scroll"
                }
                aria-label="Toggle auto scroll"
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
                    settings.autoSlideEnabled ? "translate-x-5" : ""
                  }`}
                />
              </button>
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="section3-interval"
                  className="text-xs font-semibold text-text-secondary"
                >
                  Every
                </label>
                <select
                  id="section3-interval"
                  value={settings.slideIntervalSeconds}
                  disabled={!settings.autoSlideEnabled || settingsSaving}
                  onChange={(e) =>
                    void handleSaveSettings({
                      ...settings,
                      slideIntervalSeconds: Number(e.target.value),
                    })
                  }
                  className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-line bg-page text-text-primary disabled:opacity-50 focus:outline-none focus:border-primary"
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
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-line p-4 animate-pulse">
              <div className="aspect-[16/7] bg-surface rounded-xl mb-3" />
              <div className="h-3 w-32 bg-surface rounded mb-2" />
              <div className="h-3 w-24 bg-surface rounded" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-2xl border border-line p-10 text-center">
          <div className="w-12 h-12 mx-auto mb-4 bg-red-50 rounded-full flex items-center justify-center">
            <AlertCircle className="w-6 h-6 text-red-500" />
          </div>
          <p className="text-sm text-text-secondary mb-4">{loadError}</p>
          <button
            onClick={() => void retry()}
            className="px-4 py-2 text-sm font-semibold text-white bg-brand rounded-lg hover:opacity-90"
          >
            Retry
          </button>
        </div>
      ) : banners.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line p-10 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-surface rounded-full flex items-center justify-center">
            <Megaphone className="w-8 h-8 text-text-secondary" />
          </div>
          <h3 className="text-lg font-semibold text-text-primary mb-2">
            No promotional banners yet
          </h3>
          <p className="text-sm text-text-secondary max-w-md mx-auto mb-4">
            Add up to three banners to showcase offers below the product cards in
            the customer app.
          </p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200"
          >
            <Plus className="w-4 h-4" />
            Add Banner
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {banners.map((banner, index) => (
            <div
              key={banner.id}
              className={`group bg-white rounded-2xl border border-line overflow-hidden hover:shadow-md transition-all duration-200 ${
                banner.is_active ? "" : "opacity-70"
              }`}
            >
              <div className="relative aspect-[16/7] bg-surface3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={banner.image_url}
                  alt={banner.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      banner.is_active
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {banner.is_active ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    {banner.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>

              <div className="p-4">
                <h3 className="text-[15px] font-semibold text-text-primary mb-0.5">
                  {banner.name}
                </h3>
                <p className="text-sm text-text-secondary">
                  {banner.offer_text || "No offer text"}
                </p>

                {tabs.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {banner.assign_all_tabs !== false ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                        All tabs
                      </span>
                    ) : (banner.tab_ids ?? []).length === 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                        No tabs
                      </span>
                    ) : (
                      (banner.tab_ids ?? []).map((tabId) => (
                        <span
                          key={tabId}
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary"
                        >
                          {tabs.find((t) => t.id === tabId)?.name || "Unnamed tab"}
                        </span>
                      ))
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-line">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/5 disabled:opacity-30 transition-colors"
                      title="Move up"
                      aria-label={`Move ${banner.name} up`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold text-text-secondary px-1">
                      #{banner.display_order}
                    </span>
                    <button
                      onClick={() => move(index, 1)}
                      disabled={index === banners.length - 1}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/5 disabled:opacity-30 transition-colors"
                      title="Move down"
                      aria-label={`Move ${banner.name} down`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleToggle(banner)}
                      className={`relative inline-flex items-center h-6 w-11 rounded-full transition-colors ${
                        banner.is_active ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                      title={banner.is_active ? "Deactivate" : "Activate"}
                      aria-label={`${banner.is_active ? "Deactivate" : "Activate"} ${banner.name}`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
                          banner.is_active ? "translate-x-5" : ""
                        }`}
                      />
                    </button>
                    <button
                      onClick={() => openEdit(banner)}
                      className="p-2 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors"
                      title="Edit"
                      aria-label={`Edit ${banner.name}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(banner)}
                      className="p-2 rounded-lg text-text-secondary hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete"
                      aria-label={`Delete ${banner.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
          <div className="bg-white rounded-2xl p-6 max-w-lg w-full mx-4 shadow-pop max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-text-primary">
                  {form.id ? "Edit Banner" : "Add Banner"}
                </h3>
                <p className="text-sm text-text-secondary mt-1">
                  The banner appears below the product cards in the customer app.
                </p>
              </div>
              <button
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wide mb-1.5">
                  Banner Image
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-28 h-16 rounded-lg overflow-hidden border border-line bg-surface flex items-center justify-center">
                    {form.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={form.previewUrl} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImagePlus className="w-6 h-6 text-text-secondary" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-brand rounded-lg hover:opacity-90"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {form.previewUrl && !form.file ? "Replace" : "Upload"}
                  </button>
                </div>
                <p className="text-xs text-text-secondary mt-1.5">
                  JPG, PNG or WebP · at least 640×240px · max 3 MB.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wide mb-1.5">
                  Status
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, isActive: !prev.isActive }))
                  }
                  className={`w-full inline-flex items-center justify-between px-3 py-2 text-sm rounded-lg border transition-colors ${
                    form.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-line bg-page text-text-secondary"
                  }`}
                >
                  <span className="font-semibold">
                    {form.isActive ? "Active" : "Inactive"}
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 rounded-full transition-colors ${
                      form.isActive ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`h-4 w-4 bg-white rounded-full shadow m-0.5 transition-transform ${
                        form.isActive ? "translate-x-4" : ""
                      }`}
                    />
                  </span>
                </button>
              </div>

              {tabs.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wide mb-1.5">
                    Display on Tabs
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        assignAllTabs: !prev.assignAllTabs,
                        tabIds: !prev.assignAllTabs ? [] : prev.tabIds,
                      }))
                    }
                    className={`w-full inline-flex items-center justify-between px-3 py-2 text-sm rounded-lg border transition-colors ${
                      form.assignAllTabs
                        ? "border-primary/30 bg-primary/5 text-primary"
                        : "border-line bg-page text-text-secondary"
                    }`}
                  >
                    <span className="font-semibold">
                      {form.assignAllTabs
                        ? "All tabs"
                        : `Selected tabs (${form.tabIds.length})`}
                    </span>
                    <span
                      className={`inline-flex h-5 w-9 rounded-full transition-colors ${
                        form.assignAllTabs ? "bg-primary" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`h-4 w-4 bg-white rounded-full shadow m-0.5 transition-transform ${
                          form.assignAllTabs ? "translate-x-4" : ""
                        }`}
                      />
                    </span>
                  </button>

                  {!form.assignAllTabs && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {tabs.map((tab) => {
                        const assigned = form.tabIds.includes(tab.id);
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                tabIds: assigned
                                  ? prev.tabIds.filter((t) => t !== tab.id)
                                  : [...prev.tabIds, tab.id],
                              }))
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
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
                  <p className="text-xs text-text-secondary mt-1.5">
                    {form.assignAllTabs
                      ? "Shows on every tab in the customer app."
                      : "Shows only on the selected tabs."}
                  </p>
                </div>
              )}

              {formError && (
                <div className="notice flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-50 text-red-600 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? (
                    <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {saving ? "Optimizing & saving..." : form.id ? "Save Changes" : "Add Banner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-pop">
            <h3 className="text-lg font-bold text-text-primary">Delete this banner?</h3>
            <p className="text-sm text-text-secondary mt-2">
              &ldquo;{deleteTarget.name}&rdquo; and its uploaded image will be
              removed. The customer app stops showing it immediately.
            </p>
            <div className="flex items-center gap-3 mt-6 justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? (
                  <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onFileSelected(file);
        }}
      />
    </DashboardLayout>
  );
}
