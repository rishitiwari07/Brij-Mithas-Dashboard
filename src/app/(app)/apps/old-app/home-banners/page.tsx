"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getRiderHomeBannersAction,
  uploadRiderHomeBannerAction,
  replaceRiderHomeBannerAction,
  deleteRiderHomeBannerAction,
  setRiderHomeBannerActiveAction,
  type RiderHomeBanner,
  type RiderHomeBannerType,
} from "../home-banner-actions";
import {
  ArrowLeft,
  Upload,
  Power,
  Trash2,
  AlertCircle,
  Check,
  ImageIcon,
} from "lucide-react";

interface Slot {
  type: RiderHomeBannerType;
  title: string;
  description: string;
  emptyLabel: string;
}

const SLOTS: Slot[] = [
  {
    type: "online",
    title: "Home Screen Banner — For Online",
    description: "Shown below the Rider App home header when the rider is Online.",
    emptyLabel: "No Online Banner",
  },
  {
    type: "offline",
    title: "Home Screen Banner — For Offline",
    description: "Shown below the Rider App home header when the rider is Offline.",
    emptyLabel: "No Offline Banner",
  },
];

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

export default function RiderHomeBannersPage() {
  const [banners, setBanners] = useState<
    Partial<Record<RiderHomeBannerType, RiderHomeBanner>>
  >({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<RiderHomeBannerType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const inputs = useRef<
    Record<RiderHomeBannerType, HTMLInputElement | null>
  >({ online: null, offline: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getRiderHomeBannersAction();
      if (!cancelled && result.ok && result.banners) {
        const byType: Partial<Record<RiderHomeBannerType, RiderHomeBanner>> = {};
        for (const b of result.banners) byType[b.banner_type] = b;
        setBanners(byType);
      }
      if (!cancelled) setLoading(false);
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

  const run = useCallback(
    async (
      type: RiderHomeBannerType,
      action: () => Promise<{ ok: boolean; banner?: RiderHomeBanner; error?: string }>
    ) => {
      setBusy(type);
      setError(null);
      const result = await action();
      setBusy(null);
      if (result.ok) {
        setBanners((prev) => ({ ...prev, [type]: result.banner }));
        return true;
      }
      showMessage(result.error || "Something went wrong", true);
      return false;
    },
    [showMessage]
  );

  const handleFile = useCallback(
    async (slot: Slot, e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = "";

      const formData = new FormData();
      formData.append("file", file);
      const existing = banners[slot.type];

      const ok = await run(slot.type, () =>
        existing
          ? replaceRiderHomeBannerAction(existing.id, formData)
          : uploadRiderHomeBannerAction(slot.type, formData)
      );
      if (ok) showMessage(existing ? "Banner replaced!" : "Banner uploaded!", false);
    },
    [banners, run, showMessage]
  );

  const handleToggle = useCallback(
    async (slot: Slot) => {
      const banner = banners[slot.type];
      if (!banner) return;
      const ok = await run(slot.type, () =>
        setRiderHomeBannerActiveAction(banner.id, !banner.is_active)
      );
      if (ok)
        showMessage(banner.is_active ? "Banner set inactive." : "Banner set active.", false);
    },
    [banners, run, showMessage]
  );

  const handleDelete = useCallback(
    async (slot: Slot) => {
      const banner = banners[slot.type];
      if (!banner) return;
      if (!window.confirm(`Delete the ${slot.type} home banner?`)) return;

      setBusy(slot.type);
      setError(null);
      const result = await deleteRiderHomeBannerAction(banner.id);
      setBusy(null);
      if (result.ok) {
        setBanners((prev) => ({ ...prev, [slot.type]: undefined }));
        showMessage("Banner deleted!", false);
      } else {
        showMessage(result.error || "Delete failed", true);
      }
    },
    [banners, showMessage]
  );

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div>
          <Link
            href="/apps/old-app"
            className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Rider App
          </Link>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
            Home Screen Banners
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Exactly two slots — one banner for Online, one for Offline. The Rider
            App online/offline toggle picks which one is shown.
          </p>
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-[1260px]">
        {SLOTS.map((slot) => {
          const banner = banners[slot.type];
          const isBusy = busy === slot.type;
          return (
            <div
              key={slot.type}
              className="bg-white rounded-2xl border border-line p-6"
            >
              <div className="flex items-start justify-between gap-3 mb-1">
                <h3 className="text-[15px] font-semibold text-text-primary">
                  {slot.title}
                </h3>
                <span
                  className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${
                    banner?.is_active
                      ? "bg-green-50 text-green-600 border-green-200"
                      : "bg-slate-100 text-slate-500 border-slate-200"
                  }`}
                >
                  {banner ? (banner.is_active ? "Active" : "Inactive") : "Empty"}
                </span>
              </div>
              <p className="text-sm text-text-secondary mb-4">{slot.description}</p>

              <div className="mb-4">
                {banner ? (
                  <img
                    src={banner.image_url}
                    alt={`${slot.type} home banner`}
                    className="w-full h-44 object-cover rounded-xl border border-line"
                  />
                ) : (
                  <div className="w-full h-44 rounded-xl border border-dashed border-line bg-surface flex flex-col items-center justify-center gap-2">
                    <ImageIcon className="w-7 h-7 text-text-secondary" />
                    <p className="text-sm font-medium text-text-secondary">
                      {slot.emptyLabel}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => inputs.current[slot.type]?.click()}
                  disabled={isBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  {isBusy ? "Working..." : banner ? "Replace" : "Upload Banner"}
                </button>

                {banner && (
                  <>
                    <button
                      onClick={() => handleToggle(slot)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-bold text-text-primary bg-surface3 rounded-full hover:bg-[#E9EAEC] transition-colors disabled:opacity-50"
                    >
                      <Power className="w-4 h-4" />
                      {banner.is_active ? "Set Inactive" : "Set Active"}
                    </button>
                    <button
                      onClick={() => handleDelete(slot)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-bold text-red-600 bg-red-50 rounded-full hover:bg-red-100 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </>
                )}
              </div>

              <input
                ref={(el) => {
                  inputs.current[slot.type] = el;
                }}
                type="file"
                accept={ACCEPT}
                onChange={(e) => handleFile(slot, e)}
                className="hidden"
              />
            </div>
          );
        })}
      </div>

      {loading && (
        <p className="text-sm text-text-secondary mt-4">Loading banners...</p>
      )}
    </DashboardLayout>
  );
}
