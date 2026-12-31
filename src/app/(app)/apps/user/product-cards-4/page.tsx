"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  GripVertical,
  ImageOff,
  Layers,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Btn } from "@/components/ui/Btn";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Field, TextareaField } from "@/components/ui/Field";
import { usePageAccess } from "@/components/PermissionsProvider";
import { ProductCards2Preview } from "@/components/apps/product-cards/ProductCards2Preview";
import { ProductPickerModal } from "@/components/apps/product-cards/ProductPickerModal";
import {
  getProductCards4ConfigAction,
  saveProductCards4ConfigAction,
} from "../product-cards-4-actions";
import {
  listProductCatalogAction,
  type CatalogCategory,
  type CatalogProduct,
} from "../product-cards-actions";
import {
  PRODUCT_CARD_4_CARD_SLOTS,
  PRODUCT_CARD_4_DEFAULT_HEADING,
  PRODUCT_CARD_4_DEFAULT_SUBTITLE,
  autoProductCards4Config,
  productCards4ConfigsEqual,
  seedProductCards4Config,
  validateProductCards4Draft,
  type ProductCards4Config,
} from "@/lib/product-cards-4";
import {
  PRODUCT_CARD_BADGE_PRESETS,
  PRODUCT_CARD_BADGE_TONES,
  defaultProductCardSettings,
  type ProductCardBadgeTone,
  type ProductCardSettings,
} from "@/lib/product-cards";
import { cn } from "@/lib/utils";

const PAGE = "User App";

type PickerState =
  | { mode: "add" }
  | { mode: "replace"; itemId: string }
  | null;

function money(value: number): string {
  return Number.isInteger(value) ? `₹${value}` : `₹${value.toFixed(2)}`;
}

function cardIndex(config: ProductCards4Config, itemId: string): number {
  return config.cards.findIndex((card) => card.itemId === itemId);
}

function Section({
  icon: Icon,
  title,
  description,
  right,
  children,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  title: string;
  description?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-primary">
            <Icon size={16} />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-text-primary">{title}</h2>
            {description && (
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-text-secondary">
                {description}
              </p>
            )}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-4 focus-visible:ring-coral/25 disabled:opacity-50",
        checked ? "bg-brand" : "bg-line"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
          checked ? "left-[18px]" : "left-0.5"
        )}
      />
    </button>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface3/40 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-ink">{label}</p>
        {description && <p className="mt-0.5 text-[11.5px] text-muted">{description}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} disabled={disabled} label={label} />
    </div>
  );
}

function SortableProductRow({
  card,
  product,
  canEdit,
  isFirst,
  isLast,
  onEdit,
  onRemove,
  onMove,
}: {
  card: ProductCardSettings;
  product: CatalogProduct | undefined;
  canEdit: boolean;
  isFirst: boolean;
  isLast: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.itemId,
    disabled: !canEdit,
  });

  const visibilityCount = Object.values(card.visibility).filter(Boolean).length;
  const badge = card.badgeEnabled ? card.badgeText.trim() : "";

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition: transition ?? undefined }}
      className={cn(
        "flex items-center gap-2.5 rounded-xl border border-line bg-white px-2.5 py-2",
        isDragging && "z-10 opacity-70 shadow-pop"
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        disabled={!canEdit}
        aria-label={`Reorder ${product?.name ?? "product"}`}
        className="cursor-grab touch-none text-muted transition-colors hover:text-ink disabled:cursor-default disabled:opacity-40"
      >
        <GripVertical size={15} />
      </button>

      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface3">
        {product?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-muted">
            <ImageOff size={14} />
          </span>
        )}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-ink">
          {product?.name ?? "Product unavailable"}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted">
          <span>{product ? money(product.price) : "—"}</span>
          {product?.categoryName && <span>· {product.categoryName}</span>}
          <span>· {visibilityCount}/6 fields</span>
          {badge && (
            <span className="rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {badge}
            </span>
          )}
          {product && !product.isActive && (
            <span className="rounded-full tint-red px-1.5 py-0.5 text-[10px] font-semibold">
              Inactive
            </span>
          )}
          {product && product.isActive && !product.inStock && (
            <span className="rounded-full tint-orange px-1.5 py-0.5 text-[10px] font-semibold">
              Out of stock
            </span>
          )}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => onMove(-1)}
          disabled={!canEdit || isFirst}
          aria-label="Move up"
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface3 hover:text-ink disabled:opacity-25"
        >
          <ArrowUp size={14} />
        </button>
        <button
          type="button"
          onClick={() => onMove(1)}
          disabled={!canEdit || isLast}
          aria-label="Move down"
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface3 hover:text-ink disabled:opacity-25"
        >
          <ArrowDown size={14} />
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={!canEdit}
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface3 hover:text-ink disabled:opacity-40"
          aria-label={`Edit ${product?.name ?? "product"} card`}
        >
          <Settings2 size={14} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={!canEdit}
          aria-label={`Remove ${product?.name ?? "product"}`}
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-light hover:text-danger disabled:opacity-40"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

export default function ProductCards2Page() {
  const router = useRouter();
  const { canEdit } = usePageAccess(PAGE);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const [saved, setSaved] = useState<ProductCards4Config | null>(null);
  const [draft, setDraft] = useState<ProductCards4Config | null>(null);
  const [hasSavedConfig, setHasSavedConfig] = useState(false);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);
  const [notice, setNotice] = useState<{
    text: string;
    tone: "success" | "warn";
  } | null>(null);

  const [picker, setPicker] = useState<PickerState>(null);
  const [editorItemId, setEditorItemId] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    const [configResult, catalogResult] = await Promise.all([
      getProductCards4ConfigAction(),
      listProductCatalogAction(),
    ]);

    if (!configResult.ok) {
      setLoadError(configResult.error || "Could not load the configuration.");
      setLoading(false);
      return;
    }
    if (!catalogResult.ok || !catalogResult.products) {
      setLoadError(catalogResult.error || "Could not load your menu.");
      setLoading(false);
      return;
    }

    const catalog = catalogResult.products;
    let initial =
      configResult.config ??
      seedProductCards4Config(
        catalog.filter((p) => p.isActive && p.inStock).map((p) => p.id)
      );
    if (!configResult.config) {
      // First run for the "You May Also Like" section: seed with its own copy.
      initial = {
        ...initial,
        heading: PRODUCT_CARD_4_DEFAULT_HEADING,
        subtitle: PRODUCT_CARD_4_DEFAULT_SUBTITLE,
      };
    }

    setProducts(catalog);
    setCategories(catalogResult.categories ?? []);
    setSaved(initial);
    setDraft(initial);
    setHasSavedConfig(Boolean(configResult.hasSavedConfig));
    setLoading(false);
  }, []);

  useEffect(() => {
    // Mount-time load. The state it sets is the loaded catalog/configuration;
    // there is no external store to subscribe to, and the action is the only
    // reader, so this is the intended "fetch on mount" effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const dirty = Boolean(
    saved && draft && !productCards4ConfigsEqual(saved, draft)
  );

  const validationError = useMemo(
    () => (draft ? validateProductCards4Draft(draft) : "The configuration is not ready."),
    [draft]
  );

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3600);
    return () => clearTimeout(timer);
  }, [notice]);

  const usedItemIds = useMemo(
    () => new Set(draft ? draft.cards.map((card) => card.itemId) : []),
    [draft]
  );

  const editorLocation = useMemo(
    () =>
      draft && editorItemId && cardIndex(draft, editorItemId) >= 0
        ? cardIndex(draft, editorItemId)
        : null,
    [draft, editorItemId]
  );

  const patch = (next: Partial<ProductCards4Config>) =>
    setDraft((current) => (current ? { ...current, ...next } : current));

  /**
   * Auto mode is all-or-nothing: on generates the whole section (9 random
   * cards, one distinct badge per card) and locks every option; off unlocks
   * the same cards so they can be tweaked by hand.
   */
  const toggleAutoMode = (next: boolean) => {
    if (!canEdit) return;
    setPicker(null);
    setEditorItemId(null);

    if (!next) {
      setDraft((current) => (current ? { ...current, autoMode: false } : current));
      setNotice({
        text: "Auto mode is off — every option is editable again.",
        tone: "success",
      });
      return;
    }

    const available = products
      .filter((product) => product.isActive && product.inStock)
      .map((product) => product.id);

    setDraft((current) =>
      current ? autoProductCards4Config(current, available) : current
    );
    setNotice({
      text:
        available.length === 0
          ? "Auto mode is on, but your menu has no active in-stock products to pick from yet."
          : "Auto mode is on — 9 cards, picked at random, each with a different badge.",
      tone: available.length === 0 ? "warn" : "success",
    });
  };

  const sectionCapacityMessage = (): string => {
    const count = draft?.cards.length ?? 0;
    return `This section already has ${count} of ${PRODUCT_CARD_4_CARD_SLOTS} cards. Remove a card to add more.`;
  };

  const addProducts = (itemIds: string[]) => {
    if (!draft) return;

    const available = itemIds.filter((id) => !usedItemIds.has(id));
    const capacity = Math.max(0, PRODUCT_CARD_4_CARD_SLOTS - draft.cards.length);
    const additions = available.slice(0, capacity).map(defaultProductCardSettings);

    if (additions.length === 0) {
      setNotice({ text: sectionCapacityMessage(), tone: "warn" });
      return;
    }

    setDraft((current) =>
      current ? { ...current, cards: [...current.cards, ...additions] } : current
    );

    if (additions.length < available.length) {
      setNotice({
        text: `Added ${additions.length} of ${available.length} — this section shows up to ${PRODUCT_CARD_4_CARD_SLOTS} cards. Remove a card to fit more.`,
        tone: "warn",
      });
      return;
    }

    setNotice({
      text:
        additions.length === 1
          ? "1 product added to the section."
          : `${additions.length} products added to the section.`,
      tone: "success",
    });
  };

  const replaceProduct = (oldItemId: string, newItemId: string) => {
    if (oldItemId === newItemId) return;
    setDraft((current) => {
      if (!current) return current;
      const alreadyUsed = current.cards.some(
        (card) => card.itemId === newItemId && card.itemId !== oldItemId
      );
      if (alreadyUsed) return current;
      return {
        ...current,
        cards: current.cards.map((card) =>
          card.itemId === oldItemId ? { ...card, itemId: newItemId } : card
        ),
      };
    });
    setEditorItemId(newItemId);
  };

  const removeProduct = (itemId: string) => {
    setDraft((current) => {
      if (!current) return current;
      return { ...current, cards: current.cards.filter((card) => card.itemId !== itemId) };
    });
    if (editorItemId === itemId) setEditorItemId(null);
  };

  const updateCard = (
    itemId: string,
    updater: (card: ProductCardSettings) => ProductCardSettings
  ) => {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        cards: current.cards.map((card) =>
          card.itemId === itemId ? updater(card) : card
        ),
      };
    });
  };

  const reorderList = (activeId: string, overId: string) => {
    setDraft((current) => {
      if (!current) return current;
      const from = current.cards.findIndex((card) => card.itemId === activeId);
      const to = current.cards.findIndex((card) => card.itemId === overId);
      if (from === -1 || to === -1) return current;
      return { ...current, cards: arrayMove(current.cards, from, to) };
    });
  };

  const moveWithinList = (itemId: string, direction: -1 | 1) => {
    setDraft((current) => {
      if (!current) return current;
      const from = current.cards.findIndex((card) => card.itemId === itemId);
      const to = from + direction;
      if (from === -1 || to < 0 || to >= current.cards.length) return current;
      return { ...current, cards: arrayMove(current.cards, from, to) };
    });
  };

  const discard = () => {
    setDraft(saved);
    setConfirmDiscard(false);
    setSaveError("");
  };

  const save = async () => {
    if (!draft || saving || !canEdit) return;
    if (validationError) {
      setSaveError(validationError);
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const result = await saveProductCards4ConfigAction(draft);
      if (!result.ok || !result.config) {
        setSaveError(result.error || "Could not save the configuration.");
        return;
      }
      // Re-read happened server-side; adopting the returned config proves the
      // saved values (not just the draft) are what the app will render.
      setSaved(result.config);
      setDraft(result.config);
      setHasSavedConfig(true);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 3000);
    } catch {
      setSaveError("Could not save the configuration. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const requestBack = (e: React.MouseEvent) => {
    if (dirty) {
      e.preventDefault();
      setConfirmLeave(true);
    }
  };

  const goBack = () => {
    setConfirmLeave(false);
    router.push("/apps/user");
  };

  if (loading) {
    return (
      <DashboardLayout fullWidth>
        <div className="mx-auto max-w-[720px] space-y-4">
          <div className="h-8 w-56 animate-pulse rounded-lg bg-surface3" />
          <div className="h-[160px] animate-pulse rounded-2xl bg-surface3" />
          <div className="h-[260px] animate-pulse rounded-2xl bg-surface3" />
        </div>
      </DashboardLayout>
    );
  }

  if (!draft) {
    return (
      <DashboardLayout fullWidth>
        <div className="mx-auto max-w-[720px] rounded-2xl border border-line bg-white p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-danger">
            <AlertCircle size={16} />
            {loadError || "Could not load the Product Cards 4 configuration."}
          </div>
          <Btn className="mt-4" variant="soft" icon={Undo2} onClick={() => void load()}>
            Retry
          </Btn>
        </div>
      </DashboardLayout>
    );
  }

  const locked = !canEdit || draft.autoMode;

  return (
    <DashboardLayout fullWidth>
      <div className="max-w-[1400px]">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link
              href="/apps/user"
              onClick={requestBack}
              className="mb-2 inline-flex items-center gap-1.5 text-sm text-text-secondary transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to User App
            </Link>
            <h1 className="flex items-center gap-2 text-2xl font-bold leading-tight tracking-tight text-text-primary sm:text-[28px]">
              <Layers className="h-6 w-6 text-primary" />
              Product Cards 4
            </h1>
            <p className="mt-1.5 max-w-[620px] text-sm text-text-secondary">
              Configure the You May Also Like section, including headings, product layout,
              displayed items, badges, and card appearance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <Btn
                variant="ghost"
                size="sm"
                icon={Undo2}
                onClick={() => setConfirmDiscard(true)}
                disabled={saving}
              >
                Discard Changes
              </Btn>
            )}
            <Btn
              variant="primary"
              size="sm"
              icon={savedFlash ? Check : Save}
              onClick={() => void save()}
              loading={saving}
              disabled={!dirty || !canEdit || Boolean(validationError)}
            >
              {savedFlash ? "Saved" : "Save Changes"}
            </Btn>
          </div>
        </div>

        {!hasSavedConfig && (
          <div className="notice mb-4 flex items-start gap-2 rounded-2xl tint-orange px-4 py-3 text-[13px] font-medium">
            <Sparkles size={16} className="mt-0.5 shrink-0" />
            <span>
              This section has not been saved yet. The defaults below are seeded from your
              current menu — nothing is published until you press Save Changes.
            </span>
          </div>
        )}

        {(loadError || saveError) && (
          <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
            <AlertCircle size={16} className="shrink-0" />
            {saveError || loadError}
          </div>
        )}

        {validationError && (
          <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-orange px-4 py-3 text-[13px] font-medium">
            <AlertCircle size={16} className="shrink-0" />
            {validationError}
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-4">
            {/* ── Section content ─────────────────────────────────────── */}
            <Section
              icon={Layers}
              title="Section Content"
              description="The copy shown above the product cards in the customer app."
              right={
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-ink2">Auto mode</span>
                  <Switch
                    checked={draft.autoMode}
                    onChange={toggleAutoMode}
                    disabled={!canEdit || saving}
                    label="Auto mode"
                  />
                </div>
              }
            >
              {draft.autoMode && (
                <div className="mb-4 flex items-start gap-2 rounded-xl bg-primary/5 px-3 py-2.5 text-[12px] font-medium leading-relaxed text-text-secondary">
                  <Sparkles size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>
                    Auto mode is on: 9 cards are picked at random from your active menu,
                    each with a different badge. Heading and subtitle stay exactly as they
                    are. All options below are locked — turn Auto mode off to edit them.
                  </span>
                </div>
              )}

              <div className="grid gap-4">
                <Field
                  label="Main heading"
                  value={draft.heading}
                  maxLength={60}
                  disabled={locked}
                  onChange={(e) => patch({ heading: e.target.value })}
                  placeholder="You May Also Like"
                  description="Examples: You May Also Like, Best Sellers, Recommended for You, Trending Now."
                />

                <div className="rounded-xl border border-line bg-surface3/30 p-3.5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-semibold text-ink">Subtitle</p>
                      <p className="mt-0.5 text-[11.5px] text-muted">
                        When hidden, its space collapses completely.
                      </p>
                    </div>
                    <Switch
                      checked={draft.subtitleEnabled && draft.subtitleLines > 0}
                      onChange={(next) =>
                        patch(
                          next
                            ? { subtitleEnabled: true, subtitleLines: Math.max(1, draft.subtitleLines) }
                            : { subtitleEnabled: false }
                        )
                      }
                      disabled={locked}
                      label="Show subtitle"
                    />
                  </div>

                  <TextareaField
                    label="Subtitle text"
                    rows={2}
                    value={draft.subtitle}
                    maxLength={160}
                    disabled={locked || !draft.subtitleEnabled || draft.subtitleLines === 0}
                    onChange={(e) => patch({ subtitle: e.target.value })}
                    placeholder="Handpicked for you"
                  />
                </div>
              </div>
            </Section>

            {/* ── Product selection ─────────────────────────────────────── */}
            <Section
              icon={Layers}
              title="Product Selection"
              description="Pick products from your existing menu. A product can be placed once, and the section holds up to 9 cards."
            >
              <div className="flex flex-col gap-3">
                <div className="rounded-2xl border border-line bg-surface3/20 p-3">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-semibold text-ink">Cards</p>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-muted">
                        {draft.cards.length}{" "}
                        {draft.cards.length === 1 ? "card" : "cards"}
                      </span>
                    </div>
                    <Btn
                      variant="soft"
                      size="sm"
                      icon={Plus}
                      disabled={locked}
                      onClick={() => {
                        if (draft.cards.length >= PRODUCT_CARD_4_CARD_SLOTS) {
                          setNotice({ text: sectionCapacityMessage(), tone: "warn" });
                          return;
                        }
                        setPicker({ mode: "add" });
                      }}
                    >
                      Add Products
                    </Btn>
                  </div>

                  {draft.cards.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line bg-white/60 px-3 py-4 text-center text-[12.5px] text-muted">
                      No products in this section yet.
                    </p>
                  ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={(event: DragEndEvent) => {
                        const { active, over } = event;
                        if (!over || active.id === over.id) return;
                        reorderList(String(active.id), String(over.id));
                      }}
                    >
                      <SortableContext
                        items={draft.cards.map((card) => card.itemId)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="flex flex-col gap-1.5">
                          {draft.cards.map((card, index) => (
                            <SortableProductRow
                              key={card.itemId}
                              card={card}
                              product={productsById.get(card.itemId)}
                              canEdit={!locked}
                              isFirst={index === 0}
                              isLast={index === draft.cards.length - 1}
                              onEdit={() => setEditorItemId(card.itemId)}
                              onRemove={() => removeProduct(card.itemId)}
                              onMove={(direction) => moveWithinList(card.itemId, direction)}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  )}
                </div>
              </div>
            </Section>

            {/* ── Per-card settings ───────────────────────────────────── */}
            <Section
              icon={Settings2}
              title="Product Card Settings"
              description="Open any selected product to control its badge and which information the card shows."
            >
              {draft.cards.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[12.5px] text-muted">
                  Add products first — each card can then be configured individually.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  {draft.cards.map((card, index) => {
                    const product = productsById.get(card.itemId);
                    return (
                      <button
                        key={card.itemId}
                        type="button"
                        disabled={locked}
                        onClick={() => setEditorItemId(card.itemId)}
                        className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white text-left transition-all hover:border-primary/30 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-line disabled:hover:shadow-none"
                      >
                        <span className="relative block h-20 w-full overflow-hidden bg-surface3">
                          {product?.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageUrl}
                              alt=""
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-muted">
                              <ImageOff size={16} />
                            </span>
                          )}
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Card {index + 1}
                          </span>
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5 px-2.5 py-2">
                          <span className="truncate text-[12.5px] font-semibold text-ink">
                            {product?.name ?? "Unavailable product"}
                          </span>
                          <span className="text-[11px] text-muted">
                            {product ? money(product.price) : "—"}
                            {card.badgeEnabled && card.badgeText.trim()
                              ? ` · ${card.badgeText}`
                              : " · No badge"}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Section>
          </div>

          {/* ── Preview ─────────────────────────────────────────────── */}
          <div className="xl:sticky xl:top-4 xl:h-fit">
            <section className="rounded-2xl border border-line bg-white p-5">
              <div className="mb-4">
                <h2 className="text-[15px] font-semibold text-text-primary">Live Preview</h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-text-secondary">
                  Previews your draft. Nothing is published until you press Save Changes.
                </p>
              </div>
              <ProductCards2Preview config={draft} productsById={productsById} />
              <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
                Ratings in the preview are illustrative — the customer app shows each
                product&apos;s real review rating. The preview never adds to a cart.
              </p>
            </section>
          </div>
        </div>
      </div>

      {picker !== null && (
        <ProductPickerModal
          key={picker.mode === "replace" ? `replace:${picker.itemId}` : "add"}
          mode={picker.mode}
          rowIndex={0}
          rowCount={1}
          products={products}
          categories={categories}
          usedElsewhere={
            picker.mode === "replace"
              ? new Set([...usedItemIds].filter((id) => id !== picker.itemId))
              : usedItemIds
          }
          onClose={() => setPicker(null)}
          onAdd={(_rowIndex, itemIds) => addProducts(itemIds)}
          onReplace={(newItemId) => {
            if (picker.mode === "replace") replaceProduct(picker.itemId, newItemId);
          }}
        />
      )}

      <Modal
        open={Boolean(editorItemId && editorLocation !== null)}
        onClose={() => setEditorItemId(null)}
        title="Product card"
        description="Changes apply to this product only and are saved with Save Changes."
        size="lg"
        footer={
          <>
            {editorItemId && (
              <Btn
                variant="ghost"
                size="sm"
                icon={Trash2}
                className="mr-auto text-danger hover:bg-danger-light"
                disabled={locked}
                onClick={() => removeProduct(editorItemId)}
              >
                Remove from section
              </Btn>
            )}
            <Btn variant="soft" size="sm" onClick={() => setEditorItemId(null)}>
              Done
            </Btn>
          </>
        }
      >
        {editorLocation !== null && editorItemId ? (
          <ProductCardEditor
            card={draft.cards[editorLocation]}
            product={productsById.get(editorItemId)}
            canEdit={!locked}
            onReplace={() => setPicker({ mode: "replace", itemId: editorItemId })}
            onUpdate={(updater) => updateCard(editorItemId, updater)}
          />
        ) : (
          <p className="text-sm text-muted">Select a product to edit.</p>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={discard}
        title="Discard unsaved changes?"
        message="Your edits to Product Cards 4 have not been saved. Discarding restores the last saved configuration."
        confirmLabel="Discard changes"
        danger
      />

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={goBack}
        title="Leave without saving?"
        message="Your Product Cards 4 changes have not been saved and will be lost."
        confirmLabel="Leave page"
        danger
      />

      {savedFlash && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white animate-in">
          <CheckCircle2 size={16} />
          Product Cards 4 saved
        </div>
      )}

      {notice && !savedFlash && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[80] flex max-w-[400px] items-start gap-2.5 rounded-2xl bg-ink px-4 py-3 text-[13px] font-semibold text-white animate-in"
        >
          {notice.tone === "warn" ? (
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
          ) : (
            <Check size={16} className="mt-0.5 shrink-0" />
          )}
          {notice.text}
        </div>
      )}
    </DashboardLayout>
  );
}

/**
 * The per-card editor. All edits are live against the draft; the footer's
 * "Done" only closes the modal, while Save Changes persists the whole draft.
 * There is no row to move between — this section has columns only.
 */
function ProductCardEditor({
  card,
  product,
  canEdit,
  onReplace,
  onUpdate,
}: {
  card: ProductCardSettings;
  product: CatalogProduct | undefined;
  canEdit: boolean;
  onReplace: () => void;
  onUpdate: (updater: (card: ProductCardSettings) => ProductCardSettings) => void;
}) {
  const visibility = card.visibility;

  const setVisibility = (key: keyof typeof visibility, next: boolean) =>
    onUpdate((current) => ({
      ...current,
      visibility: { ...current.visibility, [key]: next },
    }));

  return (
    <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        <div className="overflow-hidden rounded-2xl border border-line bg-surface3">
          <div className="h-32 w-full bg-surface3">
            {product?.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted">
                <ImageOff size={20} />
              </div>
            )}
          </div>
          <div className="px-3 py-2.5">
            <p className="truncate text-[13px] font-semibold text-ink">
              {product?.name ?? "Unavailable product"}
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted">
              {product ? money(product.price) : "—"}
              {product?.categoryName ? ` · ${product.categoryName}` : ""}
            </p>
            {product && (!product.isActive || !product.inStock) && (
              <p className="mt-1.5 rounded-lg tint-orange px-2 py-1 text-[11px] font-semibold">
                {!product.isActive ? "Inactive" : "Out of stock"} — this card is hidden in the
                customer app until available again.
              </p>
            )}
          </div>
        </div>

        <Btn variant="soft" size="sm" onClick={onReplace} disabled={!canEdit}>
          Replace product
        </Btn>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="rounded-xl border border-line bg-surface3/30 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-ink">Badge</p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Stored here only — the product record is never modified.
              </p>
            </div>
            <Switch
              checked={card.badgeEnabled}
              disabled={!canEdit}
              onChange={(next) => onUpdate((current) => ({ ...current, badgeEnabled: next }))}
              label="Show badge"
            />
          </div>

          {card.badgeEnabled && (
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                {PRODUCT_CARD_BADGE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => onUpdate((current) => ({ ...current, badgeText: preset }))}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-50",
                      card.badgeText === preset
                        ? "border-brand bg-brand text-white"
                        : "border-line bg-white text-muted hover:text-ink"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Field
                  label="Badge text"
                  value={card.badgeText}
                  maxLength={24}
                  disabled={!canEdit}
                  onChange={(e) =>
                    onUpdate((current) => ({ ...current, badgeText: e.target.value }))
                  }
                  placeholder="Bestseller"
                  description="Empty text hides the badge."
                />
                <label className="text-[12px] font-semibold text-ink2">
                  Style
                  <select
                    value={card.badgeTone}
                    disabled={!canEdit}
                    onChange={(e) =>
                      onUpdate((current) => ({
                        ...current,
                        badgeTone: e.target.value as ProductCardBadgeTone,
                      }))
                    }
                    className="mt-1 block h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
                  >
                    {PRODUCT_CARD_BADGE_TONES.map((tone) => (
                      <option key={tone} value={tone}>
                        {tone === "dark" ? "Dark glass" : tone === "light" ? "Light glass" : "Brand red"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-[13px] font-semibold text-ink">Product information</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <ToggleRow
              label="Product name"
              checked={visibility.name}
              disabled={!canEdit}
              onChange={(next) => setVisibility("name", next)}
            />
            <ToggleRow
              label="Current price"
              checked={visibility.price}
              disabled={!canEdit}
              onChange={(next) => setVisibility("price", next)}
            />
            <ToggleRow
              label="Original price"
              description="Struck-through MRP"
              checked={visibility.mrp}
              disabled={!canEdit}
              onChange={(next) => setVisibility("mrp", next)}
            />
            <ToggleRow
              label="Discount"
              description="Percentage saved"
              checked={visibility.discount}
              disabled={!canEdit}
              onChange={(next) => setVisibility("discount", next)}
            />
            <ToggleRow
              label="Rating"
              checked={visibility.rating}
              disabled={!canEdit}
              onChange={(next) => setVisibility("rating", next)}
            />
            <ToggleRow
              label="Add to cart"
              checked={visibility.addToCart}
              disabled={!canEdit}
              onChange={(next) => setVisibility("addToCart", next)}
            />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Visibility only changes presentation. Pricing, stock, ratings and cart behaviour
            always come from the live product record.
          </p>
        </div>
      </div>
    </div>
  );
}
