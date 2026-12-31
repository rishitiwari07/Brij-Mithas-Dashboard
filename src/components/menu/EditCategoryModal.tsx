"use client";

import { X, ImageIcon } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import {
  uploadCategoryBannerAction,
  deleteCategoryBannerAction,
  updateMenuCategoryAction,
} from "@/app/(app)/items/actions";
import VisibilityChips from "@/components/cities/VisibilityChips";
import type { MenuItem } from "@/types/items";

type BannerStatus = "idle" | "uploading" | "success" | "error";

export default function EditCategoryModal({
  open,
  category,
  onClose,
  onSaved,
}: {
  open: boolean;
  category: MenuItem | null;
  onClose: () => void;
  onSaved: (updated: MenuItem) => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [nameHi, setNameHi] = useState(category?.name_hi ?? "");
  const [bannerUrl, setBannerUrl] = useState<string | null>(category?.image_url ?? null);
  const [bannerKey, setBannerKey] = useState<string | null>(category?.banner_object_key ?? null);
  const [bannerStatus, setBannerStatus] = useState<BannerStatus>("idle");
  const [bannerError, setBannerError] = useState("");
  const [tabIds, setTabIds] = useState<string[] | null>(
    category?.tab_ids ?? null
  );
  const [cityIds, setCityIds] = useState<string[] | null>(
    category?.city_ids ?? null
  );
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  function resetAndClose() {
    setName("");
    setNameHi("");
    setBannerUrl(null);
    setBannerKey(null);
    setBannerStatus("idle");
    setBannerError("");
    setSubmitted(false);
    onClose();
  }

  const isValid = name.trim().length > 0;

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    uploadBanner(file);
  }

  async function uploadBanner(file: File) {
    if (!category) return;
    setBannerStatus("uploading");
    setBannerError("");

    const formData = new FormData();
    formData.append("file", file);

    const result = await uploadCategoryBannerAction(category.id, formData);

    if (result.ok) {
      setBannerUrl(result.url);
      setBannerKey(result.key);
      setBannerStatus("success");
    } else {
      setBannerStatus("error");
      setBannerError(result.error);
    }
  }

  async function handleRemoveBanner() {
    if (!category || !bannerKey) return;
    setBannerStatus("uploading");
    setBannerError("");

    await deleteCategoryBannerAction(bannerKey);
    setBannerUrl(null);
    setBannerKey(null);
    setBannerStatus("idle");
  }

  async function handleSave() {
    if (!category || !isValid) return;
    setSaving(true);
    setSubmitted(true);

    try {
      const updated = await updateMenuCategoryAction(category.id, {
        name: name.trim(),
        name_hi: nameHi.trim() || null,
        image_url: bannerUrl,
        banner_object_key: bannerKey,
        tab_ids: tabIds,
        city_ids: cityIds,
      });
      onSaved(updated);
      resetAndClose();
    } catch (error) {
      console.error("Failed to update category:", error);
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && isValid && !saving) handleSave();
  }

  if (!open || !category) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[8px] animate-in"
        onClick={resetAndClose}
      />

      {/* Modal */}
      <div
        className="relative bg-white rounded-[24px] shadow-pop w-full max-w-[520px] max-h-[85vh] flex flex-col animate-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-divider shrink-0">
          <h2 className="text-[16px] font-semibold text-text-primary">
            Edit Category
          </h2>
          <button
            onClick={resetAndClose}
            className="p-1.5 rounded-xl hover:bg-surface-hover transition-colors"
          >
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {/* Category Name */}
          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-1">
              Category Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (submitted) setSubmitted(false);
              }}
              placeholder="e.g. Pizza"
              autoFocus
              onKeyDown={handleKeyDown}
              className={`w-full h-[38px] px-3.5 text-[13px] bg-white border rounded-xl focus:outline-none focus:ring-2 transition-all placeholder:text-text-muted ${
                submitted && !isValid
                  ? "border-primary focus:ring-primary/15 focus:border-primary"
                  : "border-line focus:ring-primary/15 focus:border-primary/50"
              }`}
            />
            {submitted && !isValid && (
              <p className="mt-1 text-[11px] text-primary animate-in">
                Category name is required
              </p>
            )}
          </div>

          {/* Hindi Name (optional) */}
          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-1">
              Hindi Name <span className="text-text-muted">(optional)</span>
            </label>
            <input
              type="text"
              value={nameHi}
              onChange={(e) => setNameHi(e.target.value)}
              placeholder="e.g. पिज़्ज़ा"
              onKeyDown={handleKeyDown}
              className="w-full h-[38px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted"
            />
          </div>

          {/* Category Banner */}
          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-2">
              Category Banner
            </label>

            {/* Banner preview / upload area */}
            {bannerUrl ? (
              <div className="relative rounded-xl border border-line overflow-hidden">
                <img
                  src={bannerUrl}
                  alt="Category banner"
                  className="w-full h-32 object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-white drop-shadow">
                    Banner uploaded
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={bannerStatus === "uploading"}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-white/20 backdrop-blur-sm rounded-lg hover:bg-white/30 transition-colors disabled:opacity-50"
                    >
                      Replace
                    </button>
                    <button
                      onClick={handleRemoveBanner}
                      disabled={bannerStatus === "uploading"}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-500/70 backdrop-blur-sm rounded-lg hover:bg-red-500/90 transition-colors disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {bannerStatus === "uploading" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                    <span aria-hidden="true" className="block h-3.5 w-16 rounded-full skeleton sk-shimmer" />
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={bannerStatus === "uploading"}
                className="w-full h-32 border-2 border-dashed border-line2 rounded-xl flex flex-col items-center justify-center gap-2 hover:border-primary/40 hover:bg-primary/[0.02] transition-all disabled:opacity-50"
              >
                {bannerStatus === "uploading" ? (
                  <span aria-hidden="true" className="block h-3.5 w-12 rounded-full skeleton sk-shimmer" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-text-muted" />
                )}
                <span className="text-[12px] font-medium text-text-secondary">
                  {bannerStatus === "uploading"
                    ? "Optimizing..."
                    : "Upload Banner"}
                </span>
                <span className="text-[11px] text-text-muted">
                  JPG / PNG / WEBP / AVIF · Max 1 MB
                </span>
              </button>
            )}

            {/* Error message */}
            {bannerStatus === "error" && bannerError && (
              <p className="mt-1.5 text-[11px] text-primary animate-in">
                {bannerError}
              </p>
            )}

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={handleFilePick}
            />
          </div>

          {/* Visibility: tabs + cities */}
          <VisibilityChips
            tabIds={tabIds}
            cityIds={cityIds}
            onTabIdsChange={setTabIds}
            onCityIdsChange={setCityIds}
            tabsHint="none selected = hidden from all tabs"
            tabsHidden
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-divider shrink-0">
          <button
            onClick={resetAndClose}
            className="px-4 py-2 text-[13px] font-semibold text-text-secondary border border-line rounded-full hover:bg-surface-hover transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!isValid || saving}
            className={`px-5 py-2 text-[13px] font-bold text-white rounded-full transition-all active:scale-[0.98] ${
              isValid && !saving
                ? "bg-brand hover:shadow-lg hover:shadow-primary/25"
                : "bg-line2 cursor-not-allowed"
            }`}
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
