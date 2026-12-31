"use client";

import { Ban } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CatalogProduct } from "@/app/(app)/apps/user/product-cards-actions";
import type { ProductCards2Config } from "@/lib/product-cards-2";
import { ProductCardPreview } from "./ProductCardsPreview";

/**
 * Customer-app preview for Product Cards 2.
 *
 * Same phone frame and same card preview as Product Cards 1; the only layout
 * difference is that the flat card list is chunked by the saved **columns**
 * value (the section has no row editor). The customer card never shrinks below
 * a legible width, so at phone size a high column count shows about four cards
 * and scrolls to the rest — the preview mirrors that instead of drawing nine
 * unreadable thumbnails.
 */

const PREVIEW_MAX_CARDS_PER_ROW = 4;

export function ProductCards2Preview({
  config,
  productsById,
}: {
  config: ProductCards2Config;
  productsById: Map<string, CatalogProduct>;
}) {
  const subtitleVisible =
    config.subtitleEnabled &&
    config.subtitleLines > 0 &&
    config.subtitle.trim().length > 0;

  const columns = Math.max(1, config.columns);

  return (
    <div className="flex justify-center">
      <div className="relative h-[620px] w-[280px] rounded-[40px] bg-black p-3 shadow-pop">
        <div className="absolute left-1/2 top-0 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-black" />

        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[32px] bg-[#FFFCF7]">
          <div className="px-4 pb-2 pt-8">
            <p className="text-[7px] font-semibold uppercase tracking-wider text-muted">
              Delivery to · Home
            </p>
            <div className="mt-1 flex h-6 items-center rounded-lg border border-line bg-white px-2 text-[7px] text-muted">
              Search &quot;biryani near me&quot;
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[12px] font-bold text-ink">
                  {config.heading.trim() || "Explore Our Menu"}
                </p>
                {subtitleVisible && (
                  <p
                    className={cn(
                      "mt-0.5 text-[8px] leading-tight text-muted",
                      config.subtitleWrap ? "" : "truncate"
                    )}
                    style={
                      config.subtitleWrap
                        ? {
                            display: "-webkit-box",
                            WebkitLineClamp: config.subtitleLines,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }
                        : undefined
                    }
                  >
                    {config.subtitle}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-[8px] font-semibold text-[#F52F35]">View All →</span>
            </div>

            {config.cards.length === 0 ? (
              <div className="mt-10 flex flex-col items-center gap-2 text-center text-muted">
                <Ban size={18} />
                <p className="text-[9px] leading-relaxed">
                  No products selected yet.
                  <br />
                  Use “Add Products” to pick from your menu.
                </p>
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                {Array.from(
                  { length: Math.ceil(config.cards.length / columns) },
                  (_, rowIndex) => {
                    const row = config.cards.slice(
                      rowIndex * columns,
                      rowIndex * columns + columns
                    );
                    const visible = row.slice(0, PREVIEW_MAX_CARDS_PER_ROW);
                    const hidden = row.length - visible.length;
                    return (
                      <div key={rowIndex}>
                        <div className="flex gap-1.5">
                          {visible.map((card) => {
                            const product = productsById.get(card.itemId);
                            if (!product) return null;
                            return (
                              <div
                                key={card.itemId}
                                className="min-w-0 flex-1"
                                style={{ flexBasis: 0 }}
                              >
                                <ProductCardPreview product={product} card={card} className="h-full" />
                              </div>
                            );
                          })}
                        </div>
                        {hidden > 0 && (
                          <p className="mt-0.5 text-right text-[6.5px] text-muted">
                            +{hidden} more in this row
                          </p>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
