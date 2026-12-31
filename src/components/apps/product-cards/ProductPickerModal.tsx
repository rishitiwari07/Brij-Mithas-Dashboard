"use client";

import { useMemo, useState } from "react";
import { Check, ImageOff, Search } from "lucide-react";
import { Btn } from "@/components/ui/Btn";
import { Modal } from "@/components/ui/Modal";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/utils";
import type {
  CatalogCategory,
  CatalogProduct,
} from "@/app/(app)/apps/user/product-cards-actions";

/**
 * Product selection over the restaurant's existing `items` rows.
 *
 * Never creates a product: it only returns the ids of rows the dashboard
 * already owns. Products already placed elsewhere in the section stay visible
 * but cannot be selected again (one placement per product).
 */
export function ProductPickerModal({
  mode,
  rowIndex,
  rowCount,
  products,
  categories,
  usedElsewhere,
  onClose,
  onAdd,
  onReplace,
}: {
  mode: "add" | "replace";
  rowIndex: number;
  rowCount: number;
  products: CatalogProduct[];
  categories: CatalogCategory[];
  /** Item ids already placed in the section (all rows). */
  usedElsewhere: Set<string>;
  onClose: () => void;
  onAdd: (rowIndex: number, itemIds: string[]) => void;
  onReplace: (itemId: string) => void;
}) {
  // The page mounts this component only while the picker is open (and with a
  // key per target), so every open starts from clean local state — no reset
  // effect needed.
  const [targetRow, setTargetRow] = useState(rowIndex);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [showUnavailable, setShowUnavailable] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryId && p.categoryId !== categoryId) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (!showUnavailable && (!p.isActive || !p.inStock)) return false;
      return true;
    });
  }, [products, search, categoryId, showUnavailable]);

  const toggle = (product: CatalogProduct) => {
    if (usedElsewhere.has(product.id)) return;
    if (mode === "replace") {
      setSelected((prev) => (prev[0] === product.id ? [] : [product.id]));
      return;
    }
    setSelected((prev) =>
      prev.includes(product.id) ? prev.filter((id) => id !== product.id) : [...prev, product.id]
    );
  };

  const confirm = () => {
    if (selected.length === 0) return;
    if (mode === "replace") onReplace(selected[0]);
    else onAdd(targetRow, selected);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={mode === "replace" ? "Replace product" : "Add products"}
      description={
        mode === "replace"
          ? "Choose another existing menu item for this card."
          : "Pick existing menu items and assign them to a row. Nothing is created here."
      }
      footer={
        <>
          <span className="mr-auto text-[12.5px] text-muted">
            {mode === "add" ? `${selected.length} selected` : ""}
          </span>
          <Btn variant="soft" onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            onClick={confirm}
            disabled={selected.length === 0}
            icon={mode === "replace" ? undefined : Check}
          >
            {mode === "replace" ? "Replace product" : `Add ${selected.length || ""} product${selected.length === 1 ? "" : "s"}`}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {mode === "add" && (
          <label className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink2">
            Assign to
            <select
              value={targetRow}
              onChange={(e) => setTargetRow(Number(e.target.value))}
              className="h-9 rounded-xl border border-line bg-field px-3 text-[13px] font-medium text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            >
              {Array.from({ length: rowCount }, (_, i) => (
                <option key={i} value={i}>
                  Row {i + 1}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
          <Field
            placeholder="Search products by name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="relative"
          />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-10 rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2 text-[12.5px] text-muted">
          <input
            type="checkbox"
            checked={showUnavailable}
            onChange={(e) => setShowUnavailable(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-line accent-[var(--brand)]"
          />
          Show inactive / out-of-stock products
        </label>

        <div className="max-h-[46vh] overflow-y-auto rounded-2xl border border-line">
          {products.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">
              No menu items yet. Add products in Items first.
            </p>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-muted">
              <Search size={18} />
              No products match this search.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {filtered.map((product) => {
                const used = usedElsewhere.has(product.id);
                // Replace picks exactly one product, so it highlights the first
                // (only) selection. Add mode is multi-select: EVERY chosen
                // product must show its tick, not just the first one.
                const active =
                  mode === "replace"
                    ? selected[0] === product.id
                    : selected.includes(product.id);
                const unavailable = !product.isActive || !product.inStock;
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => toggle(product)}
                      disabled={used}
                      className={cn(
                        "flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors",
                        used && "cursor-not-allowed opacity-55",
                        !used && "hover:bg-surface3",
                        active && "bg-brandsoft"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                          active
                            ? "border-brand bg-brand text-white"
                            : "border-line bg-white text-transparent"
                        )}
                      >
                        <Check size={12} />
                      </span>

                      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface3">
                        {product.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.imageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-muted">
                            <ImageOff size={14} />
                          </span>
                        )}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-semibold text-ink">
                            {product.name}
                          </span>
                          {used && (
                            <span className="shrink-0 rounded-full bg-surface3 px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                              Already added
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted">
                          <span>₹{product.price}</span>
                          {product.categoryName && <span>· {product.categoryName}</span>}
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                              unavailable ? "tint-red" : "tint-green"
                            )}
                          >
                            {!product.isActive
                              ? "Inactive"
                              : !product.inStock
                                ? "Out of stock"
                                : "Available"}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
