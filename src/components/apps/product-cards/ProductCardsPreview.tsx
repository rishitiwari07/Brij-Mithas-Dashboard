"use client";

import { Ban, ImageOff, Plus, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CatalogProduct } from "@/app/(app)/apps/user/product-cards-actions";
import type { ProductCardSettings, ProductCardsConfig } from "@/lib/product-cards";

/**
 * Customer-app card preview.
 *
 * Mirrors the shared `FoodCard` the real app renders (image on top, badge pill,
 * name, price + struck MRP, green rating pill, floating add button in the
 * bottom-right notch) at dashboard scale. Purely presentational: nothing here
 * can add to a cart.
 */

const BADGE_TONES: Record<string, string> = {
  dark: "bg-black/45 text-white border-white/25",
  light: "bg-white/90 text-ink border-black/10",
  brand: "bg-[#F5222D] text-white border-white/30",
};

/**
 * The customer card never shrinks below a legible width, so at phone size a
 * row of 5–10 shows about four cards and scrolls to the rest. The preview
 * mirrors that instead of drawing ten unreadable thumbnails.
 */
const PREVIEW_MAX_CARDS_PER_ROW = 4;

function formatPrice(value: number): string {
  return Number.isInteger(value) ? `₹${value}` : `₹${value.toFixed(2)}`;
}

export function ProductCardPreview({
  product,
  card,
  className,
}: {
  product: CatalogProduct;
  card: ProductCardSettings;
  className?: string;
}) {
  const v = card.visibility;
  const badgeVisible = card.badgeEnabled && card.badgeText.trim() !== "";
  const mrpAbovePrice = product.mrp > product.price;
  const discountPercent = mrpAbovePrice
    ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
    : 0;

  return (
    <div
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-white shadow-[0_2px_10px_-6px_rgba(0,0,0,0.25)]",
        className
      )}
    >
      <div className="relative aspect-[170/118] w-full shrink-0 overflow-hidden bg-surface3">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted">
            <ImageOff size={16} />
          </div>
        )}

        {badgeVisible && (
          <span
            className={cn(
              "absolute left-1.5 top-1.5 max-w-[85%] truncate rounded-full border px-1.5 py-[1px] text-[6.5px] font-semibold tracking-wide backdrop-blur-sm",
              BADGE_TONES[card.badgeTone] ?? BADGE_TONES.dark
            )}
          >
            {card.badgeText}
          </span>
        )}

        <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/40 text-white">
          <Star size={7} />
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 px-1.5 pb-1.5 pt-1">
        {v.name && (
          <p className="line-clamp-2 text-[8px] font-semibold leading-tight text-ink">
            {product.name}
          </p>
        )}

        {(v.price || v.mrp || v.discount) && (
          <div className="flex min-w-0 items-baseline gap-1 overflow-hidden">
            {v.price && (
              <span className="text-[9px] font-bold text-ink">{formatPrice(product.price)}</span>
            )}
            {v.mrp && mrpAbovePrice && (
              <span className="text-[7.5px] text-muted line-through">
                {formatPrice(product.mrp)}
              </span>
            )}
            {v.discount && mrpAbovePrice && (
              <span className="text-[7px] font-semibold text-success">-{discountPercent}%</span>
            )}
          </div>
        )}

        {v.rating && (
          <span className="inline-flex w-fit items-center gap-0.5 rounded-full bg-[#0E9F5C] px-1 py-[1px] text-[6.5px] font-semibold text-white">
            <Star size={5} fill="currentColor" />
            {(product.featured ? 4.7 : 4.3).toFixed(1)}
          </span>
        )}
      </div>

      {v.addToCart && (
        <span className="pointer-events-none absolute bottom-1 right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-[#FFD6DB] bg-[#1B1B1F] text-white">
          <Plus size={9} />
        </span>
      )}
    </div>
  );
}

export function ProductCardsPreview({
  config,
  productsById,
}: {
  config: ProductCardsConfig;
  productsById: Map<string, CatalogProduct>;
}) {
  const subtitleVisible =
    config.subtitleEnabled &&
    config.subtitleLines > 0 &&
    config.subtitle.trim().length > 0;
  const hasAnyProduct = config.rows.some((row) => row.products.length > 0);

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
                  {config.heading.trim() || "Popular Picks"}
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

            {!hasAnyProduct ? (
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
                {config.rows.map((row, rowIndex) => {
                  if (row.products.length === 0) return null;
                  const visible = row.products.slice(
                    0,
                    Math.min(row.cardsPerRow, PREVIEW_MAX_CARDS_PER_ROW)
                  );
                  const hidden = row.products.length - visible.length;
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
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
