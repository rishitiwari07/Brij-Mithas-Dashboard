"use client";

import { useEffect, useRef } from "react";
import { Package, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/States";
import StockToggle from "./StockToggle";
import ActionMenu from "./ActionMenu";
import type { Item } from "@/types/items";

const thumbColors = [
  "from-amber-50 to-orange-50 text-amber-600",
  "from-emerald-50 to-teal-50 text-emerald-600",
  "from-blue-50 to-indigo-50 text-blue-600",
  "from-violet-50 to-purple-50 text-violet-600",
  "from-rose-50 to-pink-50 text-rose-600",
  "from-cyan-50 to-sky-50 text-cyan-600",
];

function ItemThumb({
  name,
  index,
  url,
}: {
  name: string;
  index: number;
  url?: string;
}) {
  const color = thumbColors[index % thumbColors.length];

  // The first image (uploaded to Cloudflare R2) is the primary thumbnail; the
  // coloured initial is the fallback for items with no image yet.
  if (url) {
    return (
      <div className="w-11 h-11 rounded-2xl shrink-0 shadow-sm border border-line bg-surface3 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={name} className="w-full h-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${color} flex items-center justify-center shrink-0 shadow-sm`}
    >
      <span className="text-sm font-bold">{name.charAt(0)}</span>
    </div>
  );
}

function formatVariants(variants: Item["variants"]): string | null {
  if (!variants || variants.length === 0) return null;
  return variants
    .map((v) => {
      const opts = v.options
        .map(
          (o) =>
            `${o.label}${o.price ? " ₹" + o.price : ""}${!o.available ? " (unavailable)" : ""}`
        )
        .join(", ");
      return `${v.name}: ${opts}`;
    })
    .join(" | ");
}

export default function ItemsTable({
  items,
  onToggleStock,
  onEdit,
  onDelete,
  selectedIds,
  onToggleSelect,
  onToggleAll,
  onClearSelection,
  onBulkDelete,
  onBulkVisibility,
  deleting,
}: {
  items: Item[];
  onToggleStock?: (id: string) => void;
  onEdit?: (item: Item) => void;
  onDelete?: (item: Item) => void;
  /** Bulk selection — pass these only for members who may edit (delete). */
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleAll?: (ids: string[]) => void;
  onClearSelection?: () => void;
  onBulkDelete?: () => void;
  /** Bulk tab/city assignment for the selected products. */
  onBulkVisibility?: () => void;
  deleting?: boolean;
}) {
  const selectable = Boolean(selectedIds && onToggleSelect && onToggleAll);
  const selectedCount = selectedIds?.size ?? 0;
  const allSelected = items.length > 0 && items.every((i) => selectedIds?.has(i.id));
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedCount > 0 && !allSelected;
    }
  }, [selectedCount, allSelected]);

  const checkboxCls =
    "w-4 h-4 rounded border-line2 accent-primary cursor-pointer shrink-0";

  return (
    <div className="bg-white rounded-2xl border border-line shadow-sm overflow-hidden">
      {/* Bulk selection bar */}
      {selectable && selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-primary/[0.04] border-b border-divider animate-in">
          <p className="text-[13px] font-semibold text-text-primary">
            {selectedCount} {selectedCount === 1 ? "item" : "items"} selected
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={onClearSelection}
              disabled={deleting}
              className="text-[12px] font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
            >
              Clear
            </button>
            {onBulkVisibility && (
              <button
                onClick={onBulkVisibility}
                disabled={deleting}
                className="text-[12px] font-bold text-primary hover:text-primary-dark transition-colors disabled:opacity-50"
              >
                Assign tabs / cities
              </button>
            )}
            <button
              onClick={onBulkDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 h-[34px] px-4 text-[12px] font-bold text-white bg-primary rounded-full hover:bg-primary-dark transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting ? "Deleting…" : "Delete selected"}
            </button>
          </div>
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-divider">
              {selectable && (
                <th className="w-[44px] pl-6 pr-0 py-4">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label="Select all items"
                    checked={allSelected}
                    onChange={() => onToggleAll?.(items.map((i) => i.id))}
                    className={checkboxCls}
                  />
                </th>
              )}
              <th className="text-left px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                Item Details
              </th>
              <th className="text-left px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                Price
              </th>
              <th className="text-left px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                Stock Status & Qty
              </th>
              <th className="text-right px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => {
              const variantStr = formatVariants(item.variants);
              return (
                <tr
                  key={item.id}
                  className="border-b border-divider last:border-0 hover:bg-[#f9fafb] transition-colors duration-150 group"
                >
                  {selectable && (
                    <td className="w-[44px] pl-6 pr-0 py-4">
                      <input
                        type="checkbox"
                        aria-label={`Select ${item.name}`}
                        checked={selectedIds?.has(item.id) ?? false}
                        onChange={() => onToggleSelect?.(item.id)}
                        className={checkboxCls}
                      />
                    </td>
                  )}
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3.5">
                      <ItemThumb
                        name={item.name}
                        index={i}
                        url={item.images?.[0]?.url}
                      />
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-text-primary truncate max-w-[260px] group-hover:text-black transition-colors">
                          {item.name}
                        </p>
                        {item.description && (
                          <p className="text-[12px] text-text-muted truncate max-w-[260px] mt-0.5">
                            {item.description}
                          </p>
                        )}
                        {variantStr && (
                          <p className="text-[11px] text-text-muted mt-0.5 font-medium">
                            Variants: {variantStr}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">
                      Customer Price
                    </p>
                    <p className="text-[15px] font-bold text-text-primary mt-0.5">
                      ₹{item.price}
                    </p>
                    <p className="text-[12px] text-text-muted font-medium">
                      Your Price ₹{item.mrp}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <StockToggle
                        available={item.in_stock}
                        onToggle={
                          onToggleStock ? () => onToggleStock(item.id) : undefined
                        }
                      />
                      <div>
                        <p
                          className={`text-[12px] font-bold ${
                            item.in_stock ? "text-success" : "text-text-muted"
                          }`}
                        >
                          {item.in_stock ? "AVAILABLE" : "SOLD OUT"}
                        </p>
                        {item.in_stock && (
                          <p className="text-[12px] text-text-muted font-medium">
                            Qty: {item.stock_qty}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <ActionMenu
                      onEdit={onEdit ? () => onEdit(item) : undefined}
                      onDelete={onDelete ? () => onDelete(item) : undefined}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-divider">
        {items.map((item, i) => {
          const variantStr = formatVariants(item.variants);
          return (
            <div key={item.id} className="p-4 space-y-3">
              <div className="flex items-start gap-3">
                {selectable && (
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.name}`}
                    checked={selectedIds?.has(item.id) ?? false}
                    onChange={() => onToggleSelect?.(item.id)}
                    className={`${checkboxCls} mt-3`}
                  />
                )}
                <ItemThumb
                  name={item.name}
                  index={i}
                  url={item.images?.[0]?.url}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-text-primary truncate">
                    {item.name}
                  </p>
                  {item.description && (
                    <p className="text-[12px] text-text-muted truncate mt-0.5">
                      {item.description}
                    </p>
                  )}
                  {variantStr && (
                    <p className="text-[11px] text-text-muted mt-0.5 font-medium">
                      Variants: {variantStr}
                    </p>
                  )}
                </div>
                <ActionMenu
                  onEdit={onEdit ? () => onEdit(item) : undefined}
                  onDelete={onDelete ? () => onDelete(item) : undefined}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">
                    Price
                  </p>
                  <p className="text-[15px] font-bold text-text-primary mt-0.5">
                    ₹{item.price}
                  </p>
                  <p className="text-[12px] text-text-muted font-medium">
                    Your Price ₹{item.mrp}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <StockToggle
                    available={item.in_stock}
                    onToggle={
                      onToggleStock ? () => onToggleStock(item.id) : undefined
                    }
                  />
                  <div>
                    <p
                      className={`text-[12px] font-bold ${
                        item.in_stock ? "text-success" : "text-text-muted"
                      }`}
                    >
                      {item.in_stock ? "AVAILABLE" : "SOLD OUT"}
                    </p>
                    {item.in_stock && (
                      <p className="text-[12px] text-text-muted font-medium text-right">
                        Qty: {item.stock_qty}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty State */}
      {items.length === 0 && (
        <EmptyState
          icon={Package}
          title="No items found"
          description="Try adjusting your search or filter, or add a new item."
          minHeight={260}
        />
      )}
    </div>
  );
}
