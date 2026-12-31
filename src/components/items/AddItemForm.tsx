"use client";

import {
  X,
  Check,
  Upload,
  GripVertical,
  Plus,
  Clock,
  ChevronDown,
  Layers,
} from "lucide-react";
import { useState, useRef, useEffect, useCallback } from "react";
import type { CategoryOption, Item } from "@/types/items";
import {
  uploadItemImageAction,
  deleteItemImageAction,
} from "@/app/(app)/items/actions";
import VisibilityChips from "@/components/cities/VisibilityChips";

/* ─── Helpers: 24h ↔ 12h ─── */
function to12h(time24: string): { hour: number; minute: number; period: "AM" | "PM" } {
  const [h, m] = time24.split(":").map(Number);
  const period: "AM" | "PM" = h >= 12 ? "PM" : "AM";
  const hour12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hour: hour12, minute: m, period };
}

function to24h(hour: number, minute: number, period: "AM" | "PM"): string {
  let h = hour;
  if (period === "AM" && hour === 12) h = 0;
  else if (period === "PM" && hour !== 12) h = hour + 12;
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** One message for every rejected pick, matching what the form tells the member. */
const IMAGE_INVALID_MESSAGE =
  "Images must be JPG, PNG, WebP or AVIF and 1MB or smaller.";

/** Mirrors MAX_IMAGE_BYTES in (app)/items/actions.ts. */
const MAX_IMAGE_BYTES = 1024 * 1024;

function isAcceptableImage(file: File) {
  return (
    ["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) &&
    file.size <= MAX_IMAGE_BYTES
  );
}

/* ─── Custom Time Picker ─── */
function TimePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { hour, minute, period } = to12h(value);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("mousedown", handleClick);
      document.addEventListener("keydown", handleKey);
    }
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const display = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;

  function set(h: number, m: number, p: "AM" | "PM") {
    onChange(to24h(h, m, p));
  }

  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = Array.from({ length: 60 }, (_, i) => i);
  const periods: ("AM" | "PM")[] = ["AM", "PM"];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="h-[38px] px-3.5 pr-9 text-[13px] font-medium bg-surface3 border border-line rounded-xl text-text-primary text-left cursor-pointer hover:border-primary/40 transition-all focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/10"
      >
        {display}
      </button>
      <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />

      {open && (
        <div className="absolute left-0 top-full mt-2 bg-white border border-line rounded-2xl shadow-pop z-50 animate-in p-4 w-[280px]">
          {/* Column headers */}
          <div className="flex items-center mb-2">
            <span className="w-[92px] text-center text-[10px] font-semibold text-text-muted uppercase tracking-wider">
              Hrs
            </span>
            <span className="w-[8px]" />
            <span className="w-[92px] text-center text-[10px] font-semibold text-text-muted uppercase tracking-wider">
              Min
            </span>
            <span className="w-[8px]" />
            <span className="w-[56px] text-center text-[10px] font-semibold text-text-muted uppercase tracking-wider">
              AM/PM
            </span>
          </div>

          <div className="flex items-start">
            {/* Hours column */}
            <div className="w-[92px] h-[200px] overflow-y-auto pr-1 scrollbar-none">
              <div className="flex flex-col gap-1">
                {hours.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => set(h, minute, period)}
                    className={`w-full h-[34px] rounded-lg text-[13px] font-medium transition-all cursor-pointer ${
                      hour === h
                        ? "bg-primary text-white"
                        : "bg-surface3 text-text-secondary hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {String(h).padStart(2, "0")}
                  </button>
                ))}
              </div>
            </div>

            {/* Separator */}
            <span className="w-[8px] text-[16px] font-bold text-text-muted pt-[26px]">
              :
            </span>

            {/* Minutes column */}
            <div className="w-[92px] h-[200px] overflow-y-auto pr-1 scrollbar-none">
              <div className="flex flex-col gap-1">
                {minutes.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set(hour, m, period)}
                    className={`w-full h-[34px] rounded-lg text-[13px] font-medium transition-all cursor-pointer ${
                      minute === m
                        ? "bg-primary text-white"
                        : "bg-surface3 text-text-secondary hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {String(m).padStart(2, "0")}
                  </button>
                ))}
              </div>
            </div>

            {/* Separator */}
            <span className="w-[8px] text-[16px] font-bold text-text-muted pt-[26px]">
              :
            </span>

            {/* AM/PM column */}
            <div className="w-[56px] h-[200px] flex flex-col gap-1 pt-[26px]">
              {periods.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => set(hour, minute, p)}
                  className={`w-full h-[34px] rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                    period === p
                      ? "bg-primary text-white"
                      : "bg-surface3 text-text-secondary hover:bg-primary/10 hover:text-primary"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Types ─── */
export interface VariantOption {
  id: string;
  label: string;
  price: number;
  available: boolean;
}

export interface Variant {
  id: string;
  name: string;
  options: VariantOption[];
}

export interface NewImage {
  id: string;
  /** Blob URL while the upload runs, then the public R2 URL. */
  url: string;
  /** R2 object key — set once the file has been uploaded. */
  key?: string;
  /** The chosen file, kept only until its upload succeeds. */
  file: File | null;
  status: "uploading" | "uploaded" | "error";
  /** Why the upload failed, shown on the tile. */
  error?: string;
  /** Picked in this session — safe to delete from R2 if the tile is removed. */
  fresh?: boolean;
}

export interface NewItem {
  name: string;
  description: string;
  price: number;
  mrp: number;
  category: string;
  images: NewImage[];
  inStock: boolean;
  stockQty: number;
  /** Preserved for existing rows — the Weight field was removed from the form. */
  weight: number;
  weightUnit: "g" | "kg";
  timingEnabled: boolean;
  selectedDays: string[];
  startTime: string;
  endTime: string;
  variants: Variant[];
  /** City allow-list; null = every city. */
  cityIds: string[] | null;
  /** Tab override; null = inherit the category's tabs. */
  tabIds: string[] | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (item: NewItem) => void | Promise<void>;
  onEdit?: (item: NewItem) => void | Promise<void>;
  editItem?: Item | null;
  /**
   * Live categories straight from `menu_categories`. The page owns the list — it
   * is re-read every time this modal opens, so the dropdown can never show a
   * stale catalogue while the filter chips above show a fresh one.
   */
  categories: CategoryOption[];
  categoriesLoading?: boolean;
  categoriesError?: string;
  onRefreshCategories?: () => void;
}

const VARIANT_PRESETS = [
  { name: "Portion", options: ["Half", "Full"] },
  { name: "Size", options: ["Small", "Medium", "Large"] },
  { name: "Quantity", options: ["1 pc", "2 pcs", "3 pcs", "4 pcs", "5 pcs", "6 pcs"] },
  { name: "Serving", options: ["Regular", "Family Pack"] },
  { name: "Spice Level", options: ["Mild", "Medium", "Hot", "Extra Spicy"] },
];

const EMPTY_FORM: NewItem = {
  name: "",
  description: "",
  price: 0,
  mrp: 0,
  category: "",
  images: [],
  inStock: true,
  stockQty: 50,
  weight: 0,
  weightUnit: "g",
  timingEnabled: false,
  selectedDays: [],
  startTime: "09:00",
  endTime: "22:00",
  variants: [],
  cityIds: null,
  tabIds: null,
};

export default function AddItemForm(props: Props) {
  // Use key to force remount when editItem changes, avoiding setState-in-effect
  const formKey = props.editItem?.id || "new";
  return <AddItemFormInner key={formKey} {...props} />;
}

function AddItemFormInner({
  open,
  onClose,
  onCreate,
  onEdit,
  editItem,
  categories,
  categoriesLoading,
  categoriesError,
  onRefreshCategories,
}: Props) {
  const [form, setForm] = useState<NewItem>(
    editItem
      ? {
          name: editItem.name,
          description: editItem.description || "",
          price: editItem.price,
          mrp: editItem.mrp,
          category: editItem.category_id || "",
          images: editItem.images.map((img, i) => ({
            // Guard against legacy rows saved without an id: fall back to a
            // stable unique key so React keys never collide.
            id: img.id ?? `img-${i}-${img.url}`,
            url: img.url,
            key: img.key,
            file: null,
            status: "uploaded",
          })),
          inStock: editItem.in_stock,
          stockQty: editItem.stock_qty,
          weight: editItem.weight || 0,
          weightUnit: editItem.weight_unit as "g" | "kg",
          timingEnabled: editItem.timing_enabled,
          selectedDays: editItem.schedule?.days || [],
          startTime: editItem.schedule?.start || "09:00",
          endTime: editItem.schedule?.end || "22:00",
          variants: editItem.variants || [],
          cityIds: editItem.city_ids ?? null,
          tabIds: editItem.tab_ids ?? null,
        }
      : { ...EMPTY_FORM }
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  // Kept apart from `formError`: a rejected file belongs next to the gallery it
  // failed to join, not down in the modal footer.
  const [imageError, setImageError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);
  // Which image ids have a request genuinely in flight. This — not the tile's
  // `status` — is what stops a duplicate upload: the tile is marked "uploading"
  // *before* the request starts, so gating on status cancelled every first try.
  const inFlight = useRef<Set<string>>(new Set());

  const update = useCallback(
    <K extends keyof NewItem>(key: K, value: NewItem[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      if (submitted) setErrors((prev) => ({ ...prev, [key]: "" }));
    },
    [submitted]
  );

  // Lock body scroll
  useEffect(() => {
    if (open) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  /* ─── Computed ─── */
  const discount =
    form.mrp > 0 && form.price > 0 && form.mrp > form.price
      ? Math.round(((form.mrp - form.price) / form.mrp) * 100)
      : 0;

  const timeError =
    form.timingEnabled && form.startTime >= form.endTime
      ? "End time must be after start time"
      : form.timingEnabled && form.selectedDays.length === 0
        ? "Select at least one day"
        : "";

  /* ─── Validation ─── */
  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "Item name is required";
    if (!form.category) e.category = "Please select a category";
    if (form.price <= 0) e.price = "Price must be greater than 0";
    if (form.mrp > 0 && form.mrp < form.price)
      e.mrp = "MRP cannot be lower than the selling price";
    if (form.timingEnabled && form.startTime >= form.endTime)
      e.endTime = "End time must be after start time";
    if (form.timingEnabled && form.selectedDays.length === 0)
      e.selectedDays = "Select at least one day";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    setSubmitted(true);
    if (!validate()) return;

    // Images upload as soon as they are picked, so by now they are either done
    // or visibly failed on their tile. Never save a half-uploaded product.
    if (form.images.some((img) => img.status === "uploading")) {
      setFormError("Please wait for the images to finish uploading.");
      return;
    }
    if (form.images.some((img) => img.status === "error")) {
      setFormError("Some images failed to upload — retry or remove them, then save.");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const payload: NewItem = { ...form };
      if (editItem && onEdit) {
        await onEdit(payload);
      } else {
        await onCreate(payload);
      }
      setForm({ ...EMPTY_FORM });
      setSubmitted(false);
      setErrors({});
      setImageError("");
      onClose();
    } catch (error) {
      console.error("Failed to save item:", error);
      setFormError(
        error instanceof Error && error.message
          ? error.message
          : "Could not save the product. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    if (saving) return; // don't drop the form mid-save
    setForm({ ...EMPTY_FORM });
    setSubmitted(false);
    setErrors({});
    setFormError("");
    setImageError("");
    onClose();
  }

  const isEditing = !!editItem;

  /* ─── Image Handling ─── */
  // Files go to Cloudflare R2 the moment they are picked, so each tile can show
  // the real thumbnail and the save step has nothing left to upload.
  function patchImage(id: string, patch: Partial<NewImage>) {
    setForm((prev) => ({
      ...prev,
      images: prev.images.map((img) =>
        img.id === id ? { ...img, ...patch } : img
      ),
    }));
  }

  async function uploadImage(imageId: string, file: File) {
    if (inFlight.current.has(imageId)) return;
    inFlight.current.add(imageId);

    patchImage(imageId, { status: "uploading", error: undefined });

    try {
      const data = new FormData();
      data.append("file", file);
      // The action is this project's R2 endpoint: it awaits the PutObject and
      // answers `{ ok, image: { id, url, key } }`. Nothing here is assumed —
      // the tile only becomes "uploaded" after the awaited call comes back ok.
      const result = await uploadItemImageAction(data);
      if (result.ok) {
        patchImage(imageId, {
          url: result.image.url,
          key: result.image.key,
          file: null,
          status: "uploaded",
          error: undefined,
        });
      } else {
        patchImage(imageId, { status: "error", error: result.error });
      }
    } catch (error) {
      // Every upload ends as "uploaded" or "error" — never stuck on "uploading".
      patchImage(imageId, {
        status: "error",
        error:
          error instanceof Error && error.message
            ? error.message
            : "Image upload failed. Please try again.",
      });
    } finally {
      inFlight.current.delete(imageId);
    }
  }

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;

    const all = Array.from(files);
    const accepted = all.filter(isAcceptableImage);
    const skipped = all.length - accepted.length;

    // Never drop a file silently: say which ones did not make it and why.
    if (skipped > 0) {
      setImageError(
        accepted.length === 0
          ? IMAGE_INVALID_MESSAGE
          : `${skipped} file${skipped === 1 ? "" : "s"} skipped — ${IMAGE_INVALID_MESSAGE}`
      );
    } else {
      setImageError("");
    }

    if (accepted.length === 0) return;

    // Appended, never replaced — photos already in the gallery stay where they are.
    const picked = accepted.map((f) => ({
      id: crypto.randomUUID(),
      url: URL.createObjectURL(f),
      file: f,
      status: "uploading" as const,
      fresh: true,
    }));
    // Functional update, so an upload finishing from an earlier pick (which also
    // writes through the updater) can never be overwritten by a stale array.
    setForm((prev) => ({ ...prev, images: [...prev.images, ...picked] }));
    picked.forEach((entry) => {
      uploadImage(entry.id, entry.file);
    });
  }

  function removeImage(id: string) {
    const target = form.images.find((img) => img.id === id);
    // An object uploaded in this session is referenced by nothing yet, so drop
    // it from R2 as well. Images that were already saved stay in the bucket —
    // the item row still points at them until this form is saved.
    if (target?.fresh && target.key) {
      deleteItemImageAction(target.key).catch((error) =>
        console.error("Failed to delete image from R2:", error)
      );
    }
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((img) => img.id !== id),
    }));
  }

  function handleDragStart(index: number) {
    dragItem.current = index;
  }

  function handleDragEnter(index: number) {
    dragOverItem.current = index;
  }

  function handleImageDragEnd() {
    if (dragItem.current === null || dragOverItem.current === null) return;
    const imgs = [...form.images];
    const [dragged] = imgs.splice(dragItem.current, 1);
    imgs.splice(dragOverItem.current, 0, dragged);
    dragItem.current = null;
    dragOverItem.current = null;
    update("images", imgs);
  }

  /* ─── Variant Handling ─── */
  function addVariant(preset?: (typeof VARIANT_PRESETS)[number]) {
    const id = crypto.randomUUID();
    const options: VariantOption[] = preset
      ? preset.options.map((o) => ({
          id: crypto.randomUUID(),
          label: o,
          price: 0,
          available: true,
        }))
      : [{ id: crypto.randomUUID(), label: "", price: 0, available: true }];
    update("variants", [
      ...form.variants,
      { id, name: preset?.name || "", options },
    ]);
  }

  function updateVariantName(variantId: string, value: string) {
    update(
      "variants",
      form.variants.map((v) => (v.id === variantId ? { ...v, name: value } : v))
    );
  }

  function addOption(variantId: string) {
    update(
      "variants",
      form.variants.map((v) =>
        v.id === variantId
          ? {
              ...v,
              options: [
                ...v.options,
                { id: crypto.randomUUID(), label: "", price: 0, available: true },
              ],
            }
          : v
      )
    );
  }

  function updateOption(
    variantId: string,
    optionId: string,
    field: "label" | "price" | "available",
    value: string | number | boolean
  ) {
    update(
      "variants",
      form.variants.map((v) =>
        v.id === variantId
          ? {
              ...v,
              options: v.options.map((o) =>
                o.id === optionId ? { ...o, [field]: value } : o
              ),
            }
          : v
      )
    );
  }

  function removeOption(variantId: string, optionId: string) {
    update(
      "variants",
      form.variants.map((v) =>
        v.id === variantId
          ? { ...v, options: v.options.filter((o) => o.id !== optionId) }
          : v
      )
    );
  }

  function removeVariant(variantId: string) {
    update(
      "variants",
      form.variants.filter((v) => v.id !== variantId)
    );
  }

  if (!open) return null;

  const inputCls =
    "w-full h-[40px] px-3.5 text-[13px] bg-white border rounded-xl focus:outline-none focus:ring-2 transition-all placeholder:text-text-muted";
  const inputNormal = `${inputCls} border-line focus:ring-primary/15 focus:border-primary/50`;
  const inputError = `${inputCls} border-primary focus:ring-primary/15 focus:border-primary`;
  const labelCls = "block text-[12px] font-semibold text-text-secondary mb-1";
  const helperCls = "text-[11px] text-text-muted mt-1";

  const isFormValid = form.name.trim() && form.category && form.price > 0;
  const uploadingImages = form.images.filter(
    (img) => img.status === "uploading"
  ).length;
  const failedImages = form.images.filter((img) => img.status === "error").length;
  // Only successfully uploaded images count — one still in flight is not yet an
  // image the merchant can rely on.
  const uploadedCount = form.images.filter(
    (img) => img.status === "uploaded"
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[8px] animate-in"
        onClick={handleCancel}
      />

      {/* Modal */}
      <div
        className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[900px] max-h-[90vh] flex flex-col animate-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ─── Header ─── */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-divider shrink-0">
          <div>
            <h2 className="text-[18px] font-bold text-text-primary">
              {isEditing ? "Edit product" : "Add product"}
            </h2>
            <p className="text-[13px] text-text-secondary mt-1 max-w-[500px] leading-relaxed">
              Shown to customers on Brij Mithas orders (online). Add several photos;
              the first is the main image in listings.
            </p>
          </div>
          <button
            onClick={handleCancel}
            className="p-2 rounded-xl hover:bg-surface-hover transition-colors mt-0.5"
          >
            <X className="w-5 h-5 text-text-muted" />
          </button>
        </div>

        {/* ─── Scrollable Body ─── */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="px-6 py-6 space-y-8">
            {/* ═══ GENERAL ═══ */}
            <section>
              <div className="space-y-4">
                {/* Item Name */}
                <div>
                  <label className={labelCls}>
                    Item Name <span className="text-primary">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder="e.g. Ganpati Bhog"
                    className={errors.name && submitted ? inputError : inputNormal}
                  />
                  {errors.name && submitted && (
                    <p className="mt-1 text-[11px] text-primary">{errors.name}</p>
                  )}
                </div>

                {/* Category */}
                <div>
                  <label className={labelCls}>
                    Category <span className="text-primary">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={form.category}
                      onChange={(e) => update("category", e.target.value)}
                      disabled={categoriesLoading || !!categoriesError}
                      className={`w-full h-[40px] pl-3.5 pr-9 text-[13px] font-medium bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all cursor-pointer appearance-none disabled:opacity-60 disabled:cursor-not-allowed ${errors.category && submitted ? "border-primary" : "border-line text-text-primary"}`}
                    >
                      <option value="">
                        {categoriesLoading
                          ? "Loading categories…"
                          : categoriesError
                            ? "Categories unavailable"
                            : "Select category"}
                      </option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name_hi || c.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                  </div>
                  {categoriesError ? (
                    <p className="mt-1 text-[11px] text-primary">
                      Could not load categories ({categoriesError}).{" "}
                      <button
                        type="button"
                        onClick={onRefreshCategories}
                        className="font-semibold underline hover:no-underline cursor-pointer"
                      >
                        Retry
                      </button>
                    </p>
                  ) : (
                    !categoriesLoading &&
                    categories.length === 0 && (
                      <p className="mt-1 text-[11px] text-text-muted">
                        No active categories in the database yet.
                      </p>
                    )
                  )}
                  {errors.category && submitted && (
                    <p className="mt-1 text-[11px] text-primary">
                      {errors.category}
                    </p>
                  )}
                </div>

                {/* Visibility: tabs + cities */}
                <VisibilityChips
                  tabIds={form.tabIds}
                  cityIds={form.cityIds}
                  onTabIdsChange={(v) => update("tabIds", v)}
                  onCityIdsChange={(v) => update("cityIds", v)}
                  tabsHint="none selected = inherit the category's tabs"
                  tabsHidden
                />

                {/* Offer & Shop Price */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>
                      Offer & Shop Price <span className="text-primary">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[13px] text-text-muted font-medium">
                        ₹
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={form.price || ""}
                        onChange={(e) =>
                          update("price", parseFloat(e.target.value) || 0)
                        }
                        placeholder="0"
                        className={`${errors.price && submitted ? inputError : inputNormal} pl-7`}
                      />
                    </div>
                    {errors.price && submitted && (
                      <p className="mt-1 text-[11px] text-primary">{errors.price}</p>
                    )}
                  </div>

                  {/* Label Price (MRP) */}
                  <div>
                    <label className={labelCls}>Label Price (MRP)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[13px] text-text-muted font-medium">
                        ₹
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={form.mrp || ""}
                        onChange={(e) =>
                          update("mrp", parseFloat(e.target.value) || 0)
                        }
                        placeholder="0"
                        className={`${errors.mrp && submitted ? inputError : inputNormal} pl-7`}
                      />
                    </div>
                    {errors.mrp && submitted && (
                      <p className="mt-1 text-[11px] text-primary">{errors.mrp}</p>
                    )}
                  </div>
                </div>

                {/* Price Preview */}
                {(form.price > 0 || form.mrp > 0) && (
                  <div className="flex items-center gap-3 p-3 bg-surface3 rounded-xl border border-divider">
                    <span className="text-[13px] font-semibold text-text-primary">
                      Price Preview: ₹{form.price || 0}
                    </span>
                    {form.mrp > 0 && (
                      <>
                        <span className="text-[12px] text-text-muted line-through">
                          MRP: ₹{form.mrp}
                        </span>
                        {discount > 0 && (
                          <span className="px-2 py-0.5 text-[11px] font-bold text-success bg-success-light rounded-full">
                            {discount}% OFF
                          </span>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Stock / Inventory */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-3 bg-surface3 rounded-xl border border-divider">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => update("inStock", !form.inStock)}
                      className={`relative inline-flex h-[22px] w-[42px] items-center rounded-full transition-all duration-300 ${
                        form.inStock ? "bg-success" : "bg-line2"
                      }`}
                    >
                      <span
                        className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-md transition-all duration-300 ${
                          form.inStock ? "translate-x-[21px]" : "translate-x-[2px]"
                        }`}
                      />
                    </button>
                    <span className="text-[13px] font-medium text-text-primary">
                      In stock
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[12px] text-text-secondary font-medium shrink-0">
                      Stock quantity
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.stockQty || ""}
                      onChange={(e) =>
                        update("stockQty", parseInt(e.target.value) || 0)
                      }
                      placeholder="e.g. 50"
                      disabled={!form.inStock}
                      className={`w-[100px] h-[36px] px-3 text-[13px] bg-white border border-line rounded-xl outline-none transition-all placeholder:text-text-muted ${
                        !form.inStock
                          ? "opacity-50 cursor-not-allowed"
                          : "focus:border-primary/50 focus:ring-1 focus:ring-primary/10"
                      }`}
                    />
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className={labelCls}>Description</label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={form.description}
                    onChange={(e) => update("description", e.target.value)}
                    placeholder="Short description..."
                    className={`${inputNormal} !h-auto px-3.5 py-2.5 resize-none`}
                  />
                  <p className="mt-1 text-right text-[11px] text-text-muted">
                    {form.description.length} / 500
                  </p>
                </div>
              </div>
            </section>

            {/* ═══ IMAGES ═══ */}
            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-1">
                <h3 className="text-[14px] font-bold text-text-primary">
                  Upload multiple images
                </h3>
                <p className="text-[11px] font-semibold text-text-secondary">
                  Product images · {uploadedCount} uploaded
                  {uploadingImages > 0 && (
                    <span className="font-medium text-text-muted">
                      {" "}
                      · {uploadingImages} uploading…
                    </span>
                  )}
                  {failedImages > 0 && (
                    <span className="font-medium text-primary">
                      {" "}
                      · {failedImages} failed
                    </span>
                  )}
                </p>
              </div>
              <p className={helperCls + " mb-3"}>
                JPG, PNG, WebP, max 1MB each. Each photo uploads to Cloudflare R2
                as you pick it — drag to reorder, first = primary thumbnail.
              </p>

              {imageError && (
                <p className="mb-3 text-[11px] font-medium text-primary animate-in">
                  {imageError}
                </p>
              )}

              <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                {form.images.map((img, i) => {
                  const uploading = img.status === "uploading";
                  const failed = img.status === "error";
                  return (
                    <div
                      key={img.id ?? img.url}
                      draggable={!uploading}
                      onDragStart={() => handleDragStart(i)}
                      onDragEnter={() => handleDragEnter(i)}
                      onDragEnd={handleImageDragEnd}
                      onDragOver={(e) => e.preventDefault()}
                      title={
                        failed
                          ? img.error || "Upload failed"
                          : uploading
                            ? "Optimizing…"
                            : `${img.file?.name || "Image"} — drag to reorder`
                      }
                      className={`relative group w-20 h-20 shrink-0 rounded-[10px] border-2 overflow-hidden transition-all ${
                        uploading
                          ? "cursor-wait"
                          : "cursor-move"
                      } ${
                        failed
                          ? "border-primary"
                          : "border-line hover:border-primary/40"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt=""
                        className="w-full h-full object-cover"
                      />

                      {i === 0 && !uploading && !failed && (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[9px] font-bold text-white bg-primary rounded-md">
                          Primary
                        </span>
                      )}

                      {uploading && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/45">
                          <span aria-hidden="true" className="block h-3 w-14 rounded-full skeleton sk-shimmer" />
                          <span className="text-[9px] font-semibold text-white">
                            Optimizing
                          </span>
                        </div>
                      )}

                      {failed && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-primary/85">
                          <span className="text-[9px] font-bold text-white">
                            Upload failed
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (img.file) uploadImage(img.id, img.file);
                            }}
                            className="px-1.5 py-0.5 text-[9px] font-bold text-primary bg-white rounded-full cursor-pointer hover:bg-white/90"
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {/* Success is stated on the tile itself — no toast per image. */}
                      {img.status === "uploaded" && (
                        <span
                          title="Uploaded to Cloudflare R2"
                          className="absolute bottom-1 left-1 w-4 h-4 rounded-full bg-success flex items-center justify-center shadow-sm"
                        >
                          <Check
                            className="w-2.5 h-2.5 text-white"
                            strokeWidth={3.5}
                          />
                        </span>
                      )}

                      {!uploading && !failed && (
                        <div className="absolute bottom-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <div className="p-0.5 rounded bg-black/40">
                            <GripVertical className="w-3 h-3 text-white" />
                          </div>
                        </div>
                      )}

                      {!uploading && (
                        <button
                          type="button"
                          onClick={() => removeImage(img.id)}
                          title="Remove image"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-sm flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3 text-white" strokeWidth={2.5} />
                        </button>
                      )}
                    </div>
                  );
                })}

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-20 h-20 shrink-0 rounded-[10px] border-2 border-dashed border-line2 flex flex-col items-center justify-center gap-1 hover:border-primary/40 hover:bg-primary/[0.02] transition-all"
                >
                  <Upload className="w-[18px] h-[18px] text-text-muted" />
                  <span className="text-[10px] font-medium text-text-muted">
                    Add
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.avif"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleFiles(e.target.files);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                />
              </div>
            </section>

            {/* Weight is deliberately not editable here: it only ever fed
                proportional POS pricing and this dashboard has no POS module.
                It stays on `form` so editing a product cannot wipe the value. */}

            {/* ═══ ITEM TIMING ═══ */}
            <section className="bg-white rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-start gap-3">
                  <div className="p-1.5 rounded-lg bg-surface3 mt-0.5">
                    <Clock className="w-4 h-4 text-text-secondary" />
                  </div>
                  <div>
                    <h3 className="text-[14px] font-bold text-text-primary">
                      Item timing
                    </h3>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      Enable if this item should be available only during
                      specific times.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => update("timingEnabled", !form.timingEnabled)}
                  className={`relative inline-flex h-[24px] w-[44px] items-center rounded-full transition-all duration-300 shrink-0 ${
                    form.timingEnabled ? "bg-primary" : "bg-line2"
                  }`}
                >
                  <span
                    className={`inline-block h-[20px] w-[20px] rounded-full bg-white shadow-md transition-all duration-300 ${
                      form.timingEnabled
                        ? "translate-x-[22px]"
                        : "translate-x-[2px]"
                    }`}
                  />
                </button>
              </div>

              {form.timingEnabled && (
                <div className="mt-4 pt-4 border-t border-divider animate-in space-y-4">
                  {/* Schedule days */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[12px] font-semibold text-text-primary">
                        Schedule days
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const allDays = [
                            "Mon",
                            "Tue",
                            "Wed",
                            "Thu",
                            "Fri",
                            "Sat",
                            "Sun",
                          ];
                          const allSelected =
                            form.selectedDays.length === allDays.length;
                          update(
                            "selectedDays",
                            allSelected ? [] : allDays
                          );
                        }}
                        className="text-[11px] font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer"
                      >
                        {form.selectedDays.length === 7
                          ? "Deselect all"
                          : "Select all"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        "Mon",
                        "Tue",
                        "Wed",
                        "Thu",
                        "Fri",
                        "Sat",
                        "Sun",
                      ].map((day) => {
                        const selected = form.selectedDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              update(
                                "selectedDays",
                                selected
                                  ? form.selectedDays.filter((d) => d !== day)
                                  : [...form.selectedDays, day]
                              );
                            }}
                            className={`h-[32px] px-3.5 rounded-xl text-[12px] font-medium border transition-all cursor-pointer ${
                              selected
                                ? "bg-primary text-white border-primary"
                                : "bg-white text-text-secondary border-line hover:border-primary/40"
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Time range */}
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-text-muted" />
                      <span className="text-[12px] text-text-secondary font-medium">
                        From
                      </span>
                    </div>
                    <TimePicker
                      value={form.startTime}
                      onChange={(val) => update("startTime", val)}
                    />
                    <span className="text-[12px] text-text-secondary font-medium">
                      to
                    </span>
                    <TimePicker
                      value={form.endTime}
                      onChange={(val) => update("endTime", val)}
                    />
                  </div>
                </div>
              )}
              {timeError && submitted && (
                <p className="mt-2 text-[11px] text-primary animate-in">
                  {timeError}
                </p>
              )}
            </section>

            {/* ═══ VARIANTS ═══ */}
            <section>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-surface3">
                    <Layers className="w-4 h-4 text-text-secondary" />
                  </div>
                  <div>
                    <h3 className="text-[14px] font-bold text-text-primary leading-tight">
                      Variants & add-ons
                    </h3>
                    <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                      Sizes, options, extras
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative shrink-0">
                    <select
                      value=""
                      onChange={(e) => {
                        const preset = VARIANT_PRESETS.find((p) => p.name === e.target.value);
                        if (preset) addVariant(preset);
                      }}
                      className="h-[34px] pl-3 pr-8 text-[12px] font-medium bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all cursor-pointer appearance-none text-text-primary"
                    >
                      <option value="">Variant preset</option>
                      {VARIANT_PRESETS.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} ({p.options.slice(0, 2).join(" / ")})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
                  </div>
                  <button
                    onClick={() => addVariant()}
                    className="inline-flex items-center gap-1.5 h-[34px] px-3.5 text-[12px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:border-primary/40 hover:text-primary transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                    Add variant
                  </button>
                </div>
              </div>

              {form.variants.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 rounded-2xl border-2 border-dashed border-line bg-surface3">
                  <Layers className="w-6 h-6 text-text-muted mb-2" />
                  <p className="text-[12px] text-text-muted font-medium">
                    Optional — add variants for sizes or add-ons
                  </p>
                </div>
              )}

              <div className="space-y-4">
                {form.variants.map((variant) => (
                  <div
                    key={variant.id}
                    className="bg-white rounded-2xl border border-line p-4"
                  >
                    <div className="flex items-center gap-2 mb-3">
                      <input
                        type="text"
                        value={variant.name}
                        onChange={(e) =>
                          updateVariantName(variant.id, e.target.value)
                        }
                        placeholder="OPTION"
                        className="flex-1 h-[38px] px-3.5 text-[13px] font-semibold text-text-primary bg-surface3 border border-line rounded-xl outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/10 transition-all placeholder:text-text-muted placeholder:font-normal"
                      />
                      <button
                        onClick={() => removeVariant(variant.id)}
                        className="p-1.5 rounded-lg hover:bg-danger-light transition-colors shrink-0"
                      >
                        <X className="w-4 h-4 text-text-muted hover:text-danger" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {variant.options.map((opt) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) =>
                              updateOption(
                                variant.id,
                                opt.id,
                                "label",
                                e.target.value
                              )
                            }
                            placeholder="Label"
                            className="flex-1 h-[36px] px-3.5 text-[13px] text-text-primary bg-surface3 border border-line rounded-xl outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/10 transition-all placeholder:text-text-muted"
                          />
                          <div className="relative shrink-0">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-text-muted font-medium">
                              ₹
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={opt.price || ""}
                              onChange={(e) =>
                                updateOption(
                                  variant.id,
                                  opt.id,
                                  "price",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              placeholder="0"
                              className="w-[90px] h-[36px] pl-7 pr-2 text-[13px] text-text-primary bg-surface3 border border-line rounded-xl outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/10 transition-all placeholder:text-text-muted"
                            />
                          </div>
                          <button
                            onClick={() =>
                              updateOption(
                                variant.id,
                                opt.id,
                                "available",
                                !opt.available
                              )
                            }
                            className={`shrink-0 px-2.5 h-[36px] text-[11px] font-semibold rounded-xl border transition-all ${
                              opt.available
                                ? "bg-success-light text-success border-success/20"
                                : "bg-surface3 text-text-muted border-line"
                            }`}
                          >
                            {opt.available ? "Available" : "Unavailable"}
                          </button>
                          <button
                            onClick={() => removeOption(variant.id, opt.id)}
                            className="p-1.5 rounded-lg hover:bg-danger-light transition-colors shrink-0"
                          >
                            <X className="w-3.5 h-3.5 text-text-muted hover:text-danger" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={() => addOption(variant.id)}
                      className="inline-flex items-center gap-1.5 mt-3 px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:text-primary-dark transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                      Add option
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* ─── Footer ─── */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-divider shrink-0 bg-white">
          {formError ? (
            <p className="text-[12px] font-medium text-primary animate-in">
              {formError}
            </p>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleCancel}
              disabled={saving}
              className="px-5 py-2.5 text-[13px] font-semibold text-text-secondary border border-line rounded-full hover:bg-surface-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!isFormValid || saving || uploadingImages > 0}
              className={`px-6 py-2.5 text-[13px] font-bold text-white rounded-full transition-all active:scale-[0.98] ${
                isFormValid && !saving && uploadingImages === 0
                  ? "bg-brand hover:shadow-lg hover:shadow-primary/25"
                  : "bg-line2 cursor-not-allowed"
              }`}
            >
              {uploadingImages > 0
                ? "Optimizing images…"
                : saving
                  ? "Saving…"
                  : isEditing
                    ? "Save Changes"
                    : "Add to catalog"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
