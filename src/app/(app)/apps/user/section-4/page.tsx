"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ImageOff,
  LayoutGrid,
  Link2,
  Package,
  Plus,
  Save,
  Search,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  getSection4InitAction,
  saveSection4ConfigAction,
  stageSection4ImageUploadAction,
  discardStagedSection4ImageAction,
  type Section4Tab,
} from "../section-4-actions";
import {
  listProductCatalogAction,
  type CatalogCategory,
  type CatalogProduct,
} from "../product-cards-actions";
import {
  SECTION4_DEFAULT_TITLES,
  SECTION4_MIN_CARDS,
  emptySection4CardsConfig,
  newSection4Card,
  type Section4CardConfig,
  type Section4CardsConfig,
} from "@/lib/section4-cards";

const PAGE = "User App";

/**
 * Section 4 — the promotional card strip at the end of the User App home
 * feed. At least 4 cards; each has a title, an image (uploaded to R2), a tab
 * assignment ("All tabs" or specific tabs) and linked products (menu items —
 * one product may link to many cards). The app shows the images and, on tap,
 * the linked products.
 */
export default function Section4Page() {
  const { canEdit } = usePageAccess(PAGE);

  const [saved, setSaved] = useState<Section4CardsConfig | null>(null);
  const [draft, setDraft] = useState<Section4CardsConfig | null>(null);
  const [tabs, setTabs] = useState<Section4Tab[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  // Catalog (for the product picker): loaded once with the page.
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategory[]>([]);

  // Per-card product picker state.
  const [pickerCardId, setPickerCardId] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerCategoryId, setPickerCategoryId] = useState("");
  const [pickerSelected, setPickerSelected] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const result = await getSection4InitAction();
    if (!result.ok) {
      setLoadError(result.error || "Could not load the configuration.");
      setLoading(false);
      return;
    }
    const initial = result.config ?? emptySection4CardsConfig();
    setTabs(result.tabs ?? []);
    setSaved(initial);
    setDraft(initial);
    // Menu catalog for the product picker — best-effort, never blocks the page.
    const catalogFallback: {
      ok: boolean;
      products?: CatalogProduct[];
      categories?: CatalogCategory[];
    } = { ok: false };
    const catalog = await listProductCatalogAction().catch(() => catalogFallback);
    if (catalog.ok) {
      setCatalogProducts(catalog.products ?? []);
      setCatalogCategories(catalog.categories ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dirty = Boolean(
    saved && draft && JSON.stringify(saved) !== JSON.stringify(draft)
  );

  const patchCard = (
    id: string,
    patch: Partial<
      Pick<
        Section4CardConfig,
        | "title"
        | "imageUrl"
        | "objectKey"
        | "assignAllTabs"
        | "tabIds"
        | "productIds"
      >
    >
  ) => {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        cards: current.cards.map((card) =>
          card.id === id ? { ...card, ...patch } : card
        ),
      };
    });
  };

  const openPicker = (card: Section4CardConfig) => {
    if (!canEdit) return;
    setPickerCardId(card.id);
    setPickerSelected([...card.productIds]);
    setPickerSearch("");
    setPickerCategoryId("");
  };

  const togglePickerProduct = (id: string) => {
    setPickerSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const confirmPicker = () => {
    if (!pickerCardId) return;
    patchCard(pickerCardId, { productIds: pickerSelected });
    setPickerCardId(null);
  };

  const pickerFiltered = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return catalogProducts.filter((p) => {
      if (pickerCategoryId && p.categoryId !== pickerCategoryId) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalogProducts, pickerSearch, pickerCategoryId]);

  const addCard = () => {
    if (!canEdit) return;
    setDraft((current) => ({
      ...(current ?? emptySection4CardsConfig()),
      cards: [...(current?.cards ?? []), newSection4Card()],
    }));
  };

  const removeCard = (id: string) => {
    if (!canEdit || !draft || draft.cards.length <= SECTION4_MIN_CARDS) return;
    setDraft((current) => {
      if (!current) return current;
      return { ...current, cards: current.cards.filter((c) => c.id !== id) };
    });
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const id = uploadTargetId;
    if (!file || !id) return;
    e.target.value = "";
    setUploadTargetId(null);
    setUploadingId(id);
    const formData = new FormData();
    formData.append("file", file);
    const result = await stageSection4ImageUploadAction(formData);
    setUploadingId(null);
    if (!result.ok || !result.staged) {
      setSaveError(result.error || "Image upload failed.");
      return;
    }
    patchCard(id, {
      imageUrl: result.staged.mediaUrl,
      objectKey: result.staged.objectKey,
    });
    setSaveError("");
  };

  const removeImage = async (id: string) => {
    const card = draft?.cards.find((c) => c.id === id);
    if (!card) return;
    patchCard(id, { imageUrl: "", objectKey: null });
    if (card.objectKey) {
      await discardStagedSection4ImageAction(card.objectKey).catch(() => {});
    }
  };

  const save = async () => {
    if (!draft || saving || !canEdit) return;
    setSaving(true);
    setSaveError("");
    const result = await saveSection4ConfigAction(draft);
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

  const cards = draft?.cards ?? [];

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
              Section 4
            </h1>
            <p className="mt-1.5 max-w-[620px] text-sm text-text-secondary">
              Configure the promotional cards at the end of the customer home
              feed — at least {SECTION4_MIN_CARDS}, each assignable to all or
              specific tabs. Upload one image per card (no size limit); the app
              shows the image only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: SECTION4_MIN_CARDS }).map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-surface3" />
            ))}
          </div>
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map((card) => (
                <div
                  key={card.id}
                  className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={card.title}
                      onChange={(e) => patchCard(card.id, { title: e.target.value })}
                      placeholder="Card title"
                      disabled={!canEdit}
                      className="w-full rounded-lg border border-line bg-page px-2.5 py-1.5 text-[13px] font-semibold text-text-primary outline-none transition-colors focus:border-primary/40 focus:ring-4 focus:ring-primary/10 disabled:opacity-60"
                    />
                    {card.slot && (
                      <span className="shrink-0 rounded-full bg-surface3 px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                        {SECTION4_DEFAULT_TITLES[card.slot]}
                      </span>
                    )}
                  </div>

                  <div className="relative h-40 w-full overflow-hidden rounded-xl bg-surface3">
                    {card.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={card.imageUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted">
                        <ImageOff size={24} />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Btn
                      variant="soft"
                      size="sm"
                      icon={Upload}
                      onClick={() => {
                        setUploadTargetId(card.id);
                        fileInputRef.current?.click();
                      }}
                      loading={uploadingId === card.id}
                      disabled={!canEdit}
                    >
                      {card.imageUrl ? "Replace" : "Upload image"}
                    </Btn>
                    {card.imageUrl && (
                      <Btn
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        onClick={() => removeImage(card.id)}
                        disabled={!canEdit}
                      >
                        Remove
                      </Btn>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">
                      Linked products
                    </label>
                    {card.productIds.length > 0 ? (
                      <div className="mb-2 flex items-center gap-2 rounded-lg border border-line bg-page px-2.5 py-2">
                        <Package size={14} className="shrink-0 text-muted" />
                        <span className="truncate text-[12px] font-semibold text-text-primary">
                          {card.productIds.length}{" "}
                          {card.productIds.length === 1 ? "product" : "products"} linked
                        </span>
                      </div>
                    ) : (
                      <p className="mb-2 text-xs text-text-secondary">
                        No products linked yet.
                      </p>
                    )}
                    <Btn
                      variant="soft"
                      size="sm"
                      icon={Link2}
                      onClick={() => openPicker(card)}
                      disabled={!canEdit}
                    >
                      {card.productIds.length > 0 ? "Edit products" : "Link products"}
                    </Btn>
                  </div>

                  {tabs.length > 0 && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Display on Tabs
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const nextAll = !card.assignAllTabs;
                          patchCard(card.id, {
                            assignAllTabs: nextAll,
                            tabIds: nextAll ? [] : card.tabIds,
                          });
                        }}
                        disabled={!canEdit}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors disabled:opacity-60 ${
                          card.assignAllTabs
                            ? "border-primary/30 bg-primary/5 text-primary"
                            : "border-line bg-page text-text-secondary"
                        }`}
                      >
                        <span className="font-semibold">
                          {card.assignAllTabs
                            ? "All tabs"
                            : `Selected tabs (${card.tabIds.length})`}
                        </span>
                        <span
                          className={`inline-flex h-5 w-9 rounded-full transition-colors ${
                            card.assignAllTabs ? "bg-primary" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`m-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                              card.assignAllTabs ? "translate-x-4" : ""
                            }`}
                          />
                        </span>
                      </button>

                      {!card.assignAllTabs && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {tabs.map((tab) => {
                            const assigned = card.tabIds.includes(tab.id);
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() =>
                                  patchCard(card.id, {
                                    tabIds: assigned
                                      ? card.tabIds.filter((t) => t !== tab.id)
                                      : [...card.tabIds, tab.id],
                                  })
                                }
                                disabled={!canEdit}
                                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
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
                        {card.assignAllTabs
                          ? "Shows on every tab in the customer app."
                          : "Shows only on the selected tabs."}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-line pt-2">
                    <Btn
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() => removeCard(card.id)}
                      disabled={!canEdit || cards.length <= SECTION4_MIN_CARDS}
                    >
                      Remove card
                    </Btn>
                    <span className="text-[10.5px] font-semibold text-muted">
                      Card {cards.indexOf(card) + 1} of {cards.length}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <Btn variant="soft" icon={Plus} onClick={addCard} disabled={!canEdit}>
                Add card
              </Btn>
              <p className="mt-2 text-xs text-text-secondary">
                Minimum {SECTION4_MIN_CARDS} cards. Cards without an uploaded
                image fall back to demo content in the app.
              </p>
            </div>
          </>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFile(e)}
        className="hidden"
      />

      {pickerCardId !== null && (
        <Modal
          open
          onClose={() => setPickerCardId(null)}
          size="xl"
          title={
            draft?.cards.find((card) => card.id === pickerCardId)?.title.trim() ||
            "Link products"
          }
          description="Pick menu items for this card. A product can be linked to multiple cards."
          footer={
            <>
              <span className="mr-auto text-[12.5px] text-muted">
                {pickerSelected.length} selected
              </span>
              <Btn variant="soft" onClick={() => setPickerCardId(null)}>
                Cancel
              </Btn>
              <Btn
                onClick={confirmPicker}
                disabled={pickerSelected.length === 0}
                icon={Check}
              >
                Save selection
              </Btn>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
              <Field
                placeholder="Search products by name…"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                className="relative"
              />
              <select
                value={pickerCategoryId}
                onChange={(e) => setPickerCategoryId(e.target.value)}
                className="h-10 rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
                aria-label="Filter by category"
              >
                <option value="">All categories</option>
                {catalogCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[46vh] overflow-y-auto rounded-2xl border border-line">
              {catalogProducts.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted">
                  No menu items yet. Add products in Items first.
                </p>
              ) : pickerFiltered.length === 0 ? (
                <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-muted">
                  <Search size={18} />
                  No products match this search.
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {pickerFiltered.map((product) => {
                    const active = pickerSelected.includes(product.id);
                    return (
                      <li key={product.id}>
                        <button
                          type="button"
                          onClick={() => togglePickerProduct(product.id)}
                          className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                            active ? "bg-brandsoft" : "hover:bg-surface3"
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              active
                                ? "border-brand bg-brand text-white"
                                : "border-line bg-surface"
                            }`}
                          >
                            {active && <Check size={13} />}
                          </span>
                          {product.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageUrl}
                              alt=""
                              className="h-9 w-9 rounded-lg object-cover"
                            />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-ink">
                              {product.name}
                            </span>
                            <span className="block text-[11.5px] text-muted">
                              {product.categoryName ?? "Uncategorised"} · ₹
                              {product.price}
                            </span>
                          </span>
                          {(!product.isActive || !product.inStock) && (
                            <span className="shrink-0 text-[10.5px] font-bold uppercase text-muted">
                              Unavailable
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </Modal>
      )}

      {savedFlash && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white animate-in">
          <CheckCircle2 size={16} />
          Section 4 saved
        </div>
      )}
    </DashboardLayout>
  );
}
