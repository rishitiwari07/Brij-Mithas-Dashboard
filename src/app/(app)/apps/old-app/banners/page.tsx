"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getRiderBannersAction,
  uploadRiderBannerAction,
  replaceRiderBannerAction,
  deleteRiderBannerAction,
  reorderRiderBannersAction,
  type RiderBanner,
} from "../banner-actions";
import {
  ArrowLeft,
  Plus,
  GripVertical,
  AlertCircle,
  Check,
  Megaphone,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const MAX_BANNERS = 10;

function SortableBannerCard({
  banner,
  index,
  onReplace,
  onDelete,
}: {
  banner: RiderBanner;
  index: number;
  onReplace: (banner: RiderBanner) => void;
  onDelete: (banner: RiderBanner) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: banner.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || "transform 300ms cubic-bezier(0.25, 1, 0.5, 1)",
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="aspect-square rounded-2xl border-2 border-dashed border-primary/25 bg-primary/[0.03]"
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group relative aspect-square rounded-2xl overflow-hidden border border-line bg-white shadow-sm hover:shadow-md transition-all duration-200"
    >
      <img
        src={banner.image_url}
        alt={`Rider banner ${index + 1}`}
        className="w-full h-full object-cover"
      />

      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

      <div
        {...attributes}
        {...listeners}
        className="absolute top-2 left-2 p-1.5 bg-white/90 rounded-lg shadow-sm cursor-grab active:cursor-grabbing touch-none opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <GripVertical className="w-4 h-4 text-text-secondary" />
      </div>

      <div className="absolute top-2 right-2 px-2 py-0.5 bg-black/60 rounded-full text-[11px] font-bold text-white">
        #{index + 1}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-3 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
        <button
          onClick={() => onReplace(banner)}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-white/20 backdrop-blur-sm rounded-lg hover:bg-white/30 transition-colors"
        >
          Replace
        </button>
        <button
          onClick={() => onDelete(banner)}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-red-500/80 backdrop-blur-sm rounded-lg hover:bg-red-600 transition-colors"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

function BannerCardSkeleton() {
  return (
    <div className="aspect-square rounded-2xl border border-line bg-surface animate-pulse" />
  );
}

export default function RiderBannersPage() {
  const [banners, setBanners] = useState<RiderBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<RiderBanner | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewAuthTab, setPreviewAuthTab] = useState<"phone" | "email">("phone");
  const [isReordering, setIsReordering] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTarget, setReplaceTarget] = useState<RiderBanner | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getRiderBannersAction();
      if (!cancelled && result.ok && result.banners) {
        setBanners(result.banners);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  useEffect(() => {
    if (banners.length === 0) return;
    const timer = setInterval(() => {
      setPreviewIndex((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length]);

  const showMessage = (msg: string, isError: boolean) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 3000);
  };

  const handleUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = "";

      setUploading(true);
      setError(null);
      const formData = new FormData();
      formData.append("file", file);

      const result = await uploadRiderBannerAction(formData);
      setUploading(false);

      if (result.ok && result.banner) {
        setBanners((prev) => [...prev, result.banner!]);
        showMessage("Banner uploaded!", false);
      } else {
        showMessage(result.error || "Upload failed", true);
      }
    },
    []
  );

  const handleReplace = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !replaceTarget) return;
      e.target.value = "";

      setUploading(true);
      setError(null);
      const formData = new FormData();
      formData.append("file", file);

      const result = await replaceRiderBannerAction(replaceTarget.id, formData);
      setUploading(false);
      setReplaceTarget(null);

      if (result.ok && result.banner) {
        setBanners((prev) =>
          prev.map((b) => (b.id === replaceTarget.id ? result.banner! : b))
        );
        showMessage("Banner replaced!", false);
      } else {
        showMessage(result.error || "Replace failed", true);
      }
    },
    [replaceTarget]
  );

  const handleDelete = useCallback(async () => {
    if (!deleteConfirm) return;
    setDeleting(true);

    const result = await deleteRiderBannerAction(deleteConfirm.id);
    setDeleting(false);
    setDeleteConfirm(null);

    if (result.ok) {
      setBanners((prev) => {
        const next = prev.filter((b) => b.id !== deleteConfirm.id);
        return next.map((b, i) => ({ ...b, display_order: i }));
      });
      showMessage("Banner deleted!", false);
    } else {
      showMessage(result.error || "Delete failed", true);
    }
  }, [deleteConfirm]);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);
      if (!over || active.id === over.id || isReordering) return;

      const previousBanners = banners;

      const oldIndex = previousBanners.findIndex((b) => b.id === active.id);
      const newIndex = previousBanners.findIndex((b) => b.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return;

      const reordered = arrayMove(previousBanners, oldIndex, newIndex);
      const withOrder = reordered.map((b, i) => ({ ...b, display_order: i }));

      setBanners(withOrder);
      setIsReordering(true);

      try {
        const result = await reorderRiderBannersAction(withOrder.map((b) => b.id));
        if (!result.ok) {
          setBanners(previousBanners);
          showMessage(result.error || "Reorder failed", true);
        }
      } catch {
        setBanners(previousBanners);
        showMessage("Reorder failed", true);
      } finally {
        setIsReordering(false);
      }
    },
    [banners, isReordering]
  );

  const activeBanner = activeId
    ? banners.find((b) => b.id === activeId)
    : null;

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <Link
              href="/apps/old-app"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Rider App
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
              Login Screen Banners
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Manage banners displayed on the Rider App login screen.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-text-secondary">
              {banners.length}/{MAX_BANNERS} banners
            </span>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || banners.length >= MAX_BANNERS}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              {uploading ? "Optimizing..." : "Add Banner"}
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-line p-6">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-text-primary">
              Banner Management
            </h3>
            <p className="text-sm text-text-secondary mt-1">
              Drag banners to change their order on the Rider App login screen.
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <BannerCardSkeleton key={i} />
              ))}
            </div>
          ) : banners.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-16 h-16 mb-4 bg-surface rounded-full flex items-center justify-center">
                <Megaphone className="w-8 h-8 text-text-secondary" />
              </div>
              <h3 className="text-lg font-semibold text-text-primary mb-2">
                No banners configured yet
              </h3>
              <p className="text-sm text-text-secondary max-w-md mb-4">
                Add up to 10 banners that will appear on the Brij Mithas Rider
                App login screen.
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200"
              >
                <Plus className="w-4 h-4" />
                Add Banner
              </button>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={(e: DragStartEvent) =>
                setActiveId(e.active.id as string)
              }
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={banners.map((b) => b.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {banners.map((banner, index) => (
                    <SortableBannerCard
                      key={banner.id}
                      banner={banner}
                      index={index}
                      onReplace={(b) => {
                        setReplaceTarget(b);
                        replaceInputRef.current?.click();
                      }}
                      onDelete={(b) => setDeleteConfirm(b)}
                    />
                  ))}
                </div>
              </SortableContext>

              <DragOverlay>
                {activeBanner ? (
                  <div className="aspect-square rounded-2xl overflow-hidden border-2 border-primary/30 shadow-pop pointer-events-none">
                    <img
                      src={activeBanner.image_url}
                      alt="Dragging"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}

          {banners.length >= MAX_BANNERS && (
            <p className="text-xs text-text-secondary mt-4 text-center">
              Maximum 10 banners reached.
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-line p-6">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-text-primary">
              Live Preview
            </h3>
            <p className="text-sm text-text-secondary mt-1">
              How banners appear on the Rider App login screen.
            </p>
          </div>

          <div className="flex justify-center">
            <div className="relative w-[280px] h-[600px] bg-black rounded-[40px] p-3 shadow-pop">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-7 bg-black rounded-b-2xl z-10" />

              <div className="relative w-full h-full bg-white rounded-[32px] overflow-hidden flex flex-col">
                {/* Banner carousel — 50% */}
                <div className="relative h-[50%] bg-surface3 overflow-hidden">
                  {banners.length > 0 ? (
                    <>
                      <img
                        src={banners[previewIndex]?.image_url}
                        alt="Banner preview"
                        className="w-full h-full object-cover transition-opacity duration-500"
                      />
                      {banners.length > 1 && (
                        <>
                          <button
                            onClick={() =>
                              setPreviewIndex(
                                (prev) =>
                                  (prev - 1 + banners.length) % banners.length
                              )
                            }
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 bg-black/30 rounded-full text-white hover:bg-black/50 transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() =>
                              setPreviewIndex(
                                (prev) => (prev + 1) % banners.length
                              )
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 bg-black/30 rounded-full text-white hover:bg-black/50 transition-colors"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
                            {banners.map((_, i) => (
                              <div
                                key={i}
                                className={`h-1.5 rounded-full transition-all duration-300 ${
                                  i === previewIndex
                                    ? "bg-[#F12D35] w-4"
                                    : "bg-white/50 w-1.5"
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center">
                      <div className="w-16 h-16 mb-3 bg-white rounded-2xl shadow-sm flex items-center justify-center">
                        <span className="text-xl font-bold text-[#F12D35]">
                          BM
                        </span>
                      </div>
                      <p className="text-xs text-gray-400">No banner</p>
                    </div>
                  )}
                </div>

                {/* Login section — 50% */}
                <div className="flex-[1] flex flex-col px-5 pt-5 pb-3 bg-white overflow-y-auto">
                  <p className="text-[15px] font-extrabold text-ink text-center mb-4 tracking-tight">
                    Rider login
                  </p>

                  {/* Phone / Email toggle */}
                  <div className="flex bg-surface3 rounded-xl p-1 mb-4">
                    <button
                      onClick={() => setPreviewAuthTab("phone")}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-[11px] font-semibold transition-all duration-200 ${
                        previewAuthTab === "phone"
                          ? "bg-white text-ink shadow-sm"
                          : "text-muted"
                      }`}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={previewAuthTab === "phone" ? "#F12D35" : "#6B7280"}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                      Phone
                    </button>
                    <button
                      onClick={() => setPreviewAuthTab("email")}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-[11px] font-semibold transition-all duration-200 ${
                        previewAuthTab === "email"
                          ? "bg-white text-ink shadow-sm"
                          : "text-muted"
                      }`}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={previewAuthTab === "email" ? "#F12D35" : "#6B7280"}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                      </svg>
                      Email
                    </button>
                  </div>

                  {/* Input field */}
                  {previewAuthTab === "phone" ? (
                    <div className="h-10 border border-line rounded-xl flex items-center px-3 mb-3">
                      <span className="text-[12px] mr-1">🇮🇳</span>
                      <span className="text-[11px] font-semibold text-ink mr-0.5">+91</span>
                      <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.5"><path d="m6 9 6 6 6-6" /></svg>
                      <div className="w-px h-3 bg-line mx-1.5" />
                      <span className="text-[11px] text-muted-2">Enter Phone Number</span>
                    </div>
                  ) : (
                    <div className="h-10 border border-line rounded-xl flex items-center px-3 mb-3">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 shrink-0">
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                      </svg>
                      <span className="text-[11px] text-muted-2">Enter Email Address</span>
                    </div>
                  )}

                  {/* Continue button */}
                  <div className="h-10 bg-[#F12D35] rounded-xl flex items-center justify-center mb-3">
                    <span className="text-[13px] font-bold text-white">Continue</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={handleUpload}
        className="hidden"
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={handleReplace}
        className="hidden"
      />

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-pop">
            <h3 className="text-lg font-bold text-text-primary">
              Delete this banner?
            </h3>
            <p className="text-sm text-text-secondary mt-2">
              Are you sure you want to remove this banner from the Rider App
              login screen?
            </p>
            <div className="flex items-center gap-3 mt-6 justify-end">
              <button
                onClick={() => setDeleteConfirm(null)}
                disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
