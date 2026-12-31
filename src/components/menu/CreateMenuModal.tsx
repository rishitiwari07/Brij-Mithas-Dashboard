"use client";

import { X, ImageIcon } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { uploadMenuBannerAction } from "@/app/(app)/items/actions";
import VisibilityChips from "@/components/cities/VisibilityChips";

type BannerStatus = "idle" | "uploading" | "success" | "error";

export default function CreateMenuModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (
    name: string,
    banner?: { image_url: string; banner_object_key: string } | null,
    visibility?: { tab_ids: string[] | null; city_ids: string[] | null }
  ) => void;
}) {
  const [name, setName] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [tabIds, setTabIds] = useState<string[] | null>(null);
  const [cityIds, setCityIds] = useState<string[] | null>(null);

  // Banner state
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [bannerKey, setBannerKey] = useState<string | null>(null);
  const [bannerStatus, setBannerStatus] = useState<BannerStatus>("idle");
  const [bannerError, setBannerError] = useState("");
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
    setSubmitted(false);
    setBannerUrl(null);
    setBannerKey(null);
    setBannerStatus("idle");
    setBannerError("");
    setTabIds(null);
    setCityIds(null);
    onClose();
  }

  const isValid = name.trim().length > 0;

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    // Client-side validation
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      setBannerStatus("error");
      setBannerError("Only JPG, PNG, WebP or AVIF images are allowed.");
      return;
    }
    if (file.size > 1024 * 1024) {
      setBannerStatus("error");
      setBannerError("Banner must be 1MB or smaller.");
      return;
    }

    setBannerStatus("uploading");
    setBannerError("");

    const formData = new FormData();
    formData.append("file", file);
    const result = await uploadMenuBannerAction(formData);

    if (result.ok) {
      setBannerUrl(result.url);
      setBannerKey(result.key);
      setBannerStatus("success");
    } else {
      setBannerStatus("error");
      setBannerError(result.error);
    }
  }

  function handleRemoveBanner() {
    setBannerUrl(null);
    setBannerKey(null);
    setBannerStatus("idle");
    setBannerError("");
  }

  function handleCreate() {
    setSubmitted(true);
    if (!isValid) return;
    const banner = bannerUrl && bannerKey
      ? { image_url: bannerUrl, banner_object_key: bannerKey }
      : null;
    onCreate(name.trim(), banner, { tab_ids: tabIds, city_ids: cityIds });
    resetAndClose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && isValid) handleCreate();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[8px] animate-in"
        onClick={resetAndClose}
      />

      {/* Modal */}
      <div
        className="relative bg-white rounded-[24px] shadow-pop w-full max-w-[520px] max-h-[90vh] flex flex-col animate-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-divider shrink-0">
          <h2 className="text-[16px] font-semibold text-text-primary">
            Create New Menu
          </h2>
          <button
            onClick={resetAndClose}
            className="p-1.5 rounded-xl hover:bg-surface-hover transition-colors"
          >
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto flex flex-col min-h-0">
          {/* Menu Name */}
          <div className="px-6 pt-3 pb-2 shrink-0">
            <label className="block text-[12px] font-medium text-text-secondary mb-1">
              Menu Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (submitted) setSubmitted(false);
              }}
              placeholder="e.g. Breakfast Specials"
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
                Menu name is required
              </p>
            )}
          </div>

          {/* Menu Banner */}
          <div className="px-6 pb-2 shrink-0">
            <label className="block text-[12px] font-medium text-text-secondary mb-1.5">
              Menu Banner <span className="text-text-muted">(optional)</span>
            </label>

            {bannerUrl ? (
              <div className="relative rounded-xl border border-line overflow-hidden">
                <img
                  src={bannerUrl}
                  alt="Menu banner"
                  className="w-full h-28 object-cover"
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
                className="w-full h-24 border-2 border-dashed border-line2 rounded-xl flex flex-col items-center justify-center gap-1.5 hover:border-primary/40 hover:bg-primary/[0.02] transition-all disabled:opacity-50"
              >
                {bannerStatus === "uploading" ? (
                  <span aria-hidden="true" className="block h-3.5 w-12 rounded-full skeleton sk-shimmer" />
                ) : (
                  <ImageIcon className="w-5 h-5 text-text-muted" />
                )}
                <span className="text-[12px] font-medium text-text-secondary">
                  Upload Menu Banner
                </span>
                <span className="text-[10px] text-text-muted">
                  Recommended: 1080 × 540 px · JPG, PNG or WebP · Max 1 MB
                </span>
              </button>
            )}

            {bannerStatus === "error" && bannerError && (
              <p className="mt-1 text-[11px] text-primary animate-in">
                {bannerError}
              </p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={handleFilePick}
            />
          </div>

          {/* Visibility: tabs + cities */}
          <div className="px-6 pb-3 shrink-0">
            <VisibilityChips
              tabIds={tabIds}
              cityIds={cityIds}
              onTabIdsChange={setTabIds}
              onCityIdsChange={setCityIds}
              tabDefault="all"
              tabsHint="none selected = hidden from all tabs"
              tabsHidden
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-divider shrink-0">
          <button
            onClick={resetAndClose}
            className="px-4 py-2 text-[13px] font-semibold text-text-secondary border border-line rounded-full hover:bg-surface-hover transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!isValid || bannerStatus === "uploading"}
            className={`px-5 py-2 text-[13px] font-bold text-white rounded-full transition-all active:scale-[0.98] ${
              isValid && bannerStatus !== "uploading"
                ? "bg-brand hover:shadow-lg hover:shadow-primary/25"
                : "bg-line2 cursor-not-allowed"
            }`}
          >
            {bannerStatus === "uploading" ? "Optimizing..." : "Create Menu"}
          </button>
        </div>
      </div>
    </div>
  );
}
