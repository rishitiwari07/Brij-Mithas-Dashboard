/**
 * Section 2 — a Product Cards–style section with the same editor behaviour,
 * but deliberately WITHOUT auto mode and WITHOUT any default product seeding:
 * the section starts empty and the owner assigns every product by hand.
 *
 * The stored shape reuses `ProductCardsConfig` (so the shared preview/editor
 * components work unchanged); `autoMode` is always forced false. A small
 * header icon (the image left of the section title in the customer app) can
 * optionally be uploaded from the dashboard.
 */
import {
  PRODUCT_CARD_DEFAULT_CARDS_PER_ROW,
  normalizeProductCardsConfig,
  productCardsConfigsEqual,
  validateProductCardsDraft,
  type ProductCardBadgeTone,
  type ProductCardsConfig,
} from "./product-cards.ts";

export const SECTION2_CARDS_SETTINGS_KEY = "user_app_section_2_cards";

/** The five light badge tones (soft pastels that work on any image). */
export const SECTION2_BADGE_TONES = [
  { value: "cream", label: "Soft cream" },
  { value: "mint", label: "Mint green" },
  { value: "lavender", label: "Lavender" },
  { value: "sky", label: "Soft blue" },
  { value: "peach", label: "Peach" },
] as const;

export type Section2BadgeTone = (typeof SECTION2_BADGE_TONES)[number]["value"];

/** Section 2 config = product-card config + optional header icon. */
export interface Section2CardsConfig extends ProductCardsConfig {}

/** A fresh Section 2: properly empty, no seeded products, no icon. */
export function emptySection2CardsConfig(): Section2CardsConfig {
  return {
    version: 1,
    heading: "",
    subtitle: "",
    subtitleEnabled: false,
    subtitleLines: 1,
    subtitleWrap: true,
    autoMode: false,
    rows: [
      {
        cardsPerRow: PRODUCT_CARD_DEFAULT_CARDS_PER_ROW,
        products: [],
      },
    ],
  };
}

/** Tolerant reader for stored values; auto mode can never come back. */
export function normalizeSection2CardsConfig(value: unknown): Section2CardsConfig {
  const normalized = normalizeProductCardsConfig(value);

  // The shared normalize coerces unknown badge tones to "dark"; Section 2's
  // light pastel tones must survive a round-trip, so re-apply the original
  // tone per card (keyed by item id).
  const allowedTones = new Set<string>([
    ...SECTION2_BADGE_TONES.map((tone) => tone.value),
    "dark",
    "light",
    "brand",
  ]);
  const rawTones = new Map<string, string>();
  const rawRows = Array.isArray((value as { rows?: unknown } | null)?.rows)
    ? ((value as { rows: unknown[] }).rows)
    : [];
  for (const entry of rawRows) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const products = Array.isArray(row.products) ? row.products : [];
    for (const product of products) {
      if (!product || typeof product !== "object") continue;
      const card = product as Record<string, unknown>;
      if (typeof card.itemId !== "string") continue;
      const tone = typeof card.badgeTone === "string" ? card.badgeTone : "dark";
      if (allowedTones.has(tone)) rawTones.set(card.itemId, tone);
    }
  }

  return {
    ...normalized,
    autoMode: false,
    rows: normalized.rows.map((row) => ({
      ...row,
      products: row.products.map((card) => {
        const tone = rawTones.get(card.itemId);
        return tone
          ? { ...card, badgeTone: tone as ProductCardBadgeTone }
          : card;
      }),
    })),
  };
}

/** Canonical comparison for the unsaved-changes state. */
export function section2CardsConfigsEqual(a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(normalizeSection2CardsConfig(a)) ===
    JSON.stringify(normalizeSection2CardsConfig(b))
  );
}

export { validateProductCardsDraft, productCardsConfigsEqual };
