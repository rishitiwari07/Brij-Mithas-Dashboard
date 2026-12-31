/**
 * "Product Cards 4" — the dashboard-managed configuration of the customer
 * app's "You May Also Like" section (the dark repeat of Explore Our Menu).
 * Its functionality is exactly Product Cards 2's: a fixed single-column layout
 * (cards stack vertically), up to 9 placed cards, auto mode generating 9
 * random cards, and the same per-card badge/visibility settings.
 *
 * Persistence lives in the existing per-tenant `app_settings` row
 * (`key = home_product_cards_4`), exactly like `home_product_cards_2`. The
 * config stores only *presentation* choices and **item ids** — never a copy of
 * the product rows — so the customer app always renders the live `items`
 * table.
 *
 * Everything here is pure: the server action uses the same validators the UI
 * uses, so a client cannot store an impossible layout.
 */

import {
  DEFAULT_PRODUCT_CARD_VISIBILITY,
  PRODUCT_CARD_BADGE_PRESETS,
  PRODUCT_CARD_BADGE_TONES,
  PRODUCT_CARD_DEFAULT_BADGE,
  defaultProductCardSettings,
  type ProductCardBadgeTone,
  type ProductCardSettings,
} from "./product-cards.ts";

export const PRODUCT_CARDS_4_SETTINGS_KEY = "home_product_cards_4";

/**
 * Default copy matches the "You May Also Like" section the customer app ships:
 * this section renders its dark cards in the same style, so it opens with the
 * repeat section's own heading and subtitle.
 */
export const PRODUCT_CARD_4_DEFAULT_HEADING = "You May Also Like";
export const PRODUCT_CARD_4_DEFAULT_SUBTITLE = "Handpicked for you";

/**
 * The layout is hardcoded to a single column — like Product Cards 2, cards
 * stack vertically one under the other. There is no dashboard choice; the
 * field stays for stored-value compatibility and always normalizes to 1.
 */
export const PRODUCT_CARD_4_MIN_COLUMNS = 1;
export const PRODUCT_CARD_4_MAX_COLUMNS = 1;
export const PRODUCT_CARD_4_DEFAULT_COLUMNS = 1;
/** Fixed capacity: the section holds up to 9 vertical cards. */
export const PRODUCT_CARD_4_CARD_SLOTS = 9;

export interface ProductCards4Config {
  version: 1;
  heading: string;
  subtitle: string;
  subtitleEnabled: boolean;
  subtitleLines: number;
  /** true = wrap naturally, false = truncate with an ellipsis. */
  subtitleWrap: boolean;
  /**
   * When true the editor is locked and the section is generated for the owner:
   * 9 random cards with a different badge each. The generated cards are still
   * stored as normal placements, so turning it off keeps the result.
   */
  autoMode: boolean;
  /** Fixed at 1: cards stack vertically one under the other. */
  columns: number;
  /** Flat list of placements, in render order (max 9). */
  cards: ProductCardSettings[];
}

export function defaultProductCards4Config(): ProductCards4Config {
  return {
    version: 1,
    heading: PRODUCT_CARD_4_DEFAULT_HEADING,
    subtitle: PRODUCT_CARD_4_DEFAULT_SUBTITLE,
    subtitleEnabled: true,
    subtitleLines: 1,
    subtitleWrap: true,
    autoMode: false,
    columns: PRODUCT_CARD_4_DEFAULT_COLUMNS,
    cards: [],
  };
}

export function seedProductCards4Config(itemIds: string[]): ProductCards4Config {
  const config = defaultProductCards4Config();
  const unique = [
    ...new Set(
      itemIds.filter((id) => typeof id === "string" && id.trim() !== "")
    ),
  ];
  config.cards = unique.slice(0, PRODUCT_CARD_4_CARD_SLOTS).map(
    defaultProductCardSettings
  );
  return config;
}

/** Fisher–Yates over a copy; the RNG is injectable so tests stay deterministic. */
function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function autoProductCards4Config(
  current: ProductCards4Config,
  itemIds: string[],
  random: () => number = Math.random
): ProductCards4Config {
  const unique = [
    ...new Set(
      itemIds.filter((id) => typeof id === "string" && id.trim() !== "")
    ),
  ];
  const picked = shuffled(unique, random).slice(
    0,
    PRODUCT_CARD_4_CARD_SLOTS
  );
  const badges = shuffled(PRODUCT_CARD_BADGE_PRESETS, random);
  const toneOffset = Math.floor(random() * PRODUCT_CARD_BADGE_TONES.length);

  const cards: ProductCardSettings[] = picked.map((itemId, index) => ({
    ...defaultProductCardSettings(itemId),
    badgeText: badges[index % badges.length],
    badgeTone:
      PRODUCT_CARD_BADGE_TONES[
        (index + toneOffset) % PRODUCT_CARD_BADGE_TONES.length
      ],
  }));

  return { ...current, autoMode: true, cards };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function cleanText(value: unknown, fallback = "", maxLength = 120): string {
  if (typeof value !== "string") return fallback;
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function badgeTone(value: unknown): ProductCardBadgeTone {
  return PRODUCT_CARD_BADGE_TONES.includes(value as ProductCardBadgeTone)
    ? (value as ProductCardBadgeTone)
    : "dark";
}

function normalizeCard(value: unknown): ProductCardSettings | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const itemId = typeof row.itemId === "string" ? row.itemId.trim() : "";
  if (!itemId) return null;

  const rawVisibility =
    row.visibility && typeof row.visibility === "object"
      ? (row.visibility as Record<string, unknown>)
      : {};

  return {
    itemId,
    badgeEnabled: bool(row.badgeEnabled, true),
    badgeText:
      typeof row.badgeText === "string"
        ? row.badgeText.trim().slice(0, 24)
        : PRODUCT_CARD_DEFAULT_BADGE,
    badgeTone: badgeTone(row.badgeTone),
    visibility: {
      name: bool(rawVisibility.name, DEFAULT_PRODUCT_CARD_VISIBILITY.name),
      price: bool(rawVisibility.price, DEFAULT_PRODUCT_CARD_VISIBILITY.price),
      mrp: bool(rawVisibility.mrp, DEFAULT_PRODUCT_CARD_VISIBILITY.mrp),
      discount: bool(rawVisibility.discount, DEFAULT_PRODUCT_CARD_VISIBILITY.discount),
      rating: bool(rawVisibility.rating, DEFAULT_PRODUCT_CARD_VISIBILITY.rating),
      addToCart: bool(rawVisibility.addToCart, DEFAULT_PRODUCT_CARD_VISIBILITY.addToCart),
    },
  };
}

export function normalizeProductCards4Config(value: unknown): ProductCards4Config {
  const fallback = defaultProductCards4Config();
  if (!value || typeof value !== "object") return fallback;

  const raw = value as Record<string, unknown>;

  const heading = cleanText(raw.heading, fallback.heading, 60) || fallback.heading;
  const subtitle =
    typeof raw.subtitle === "string"
      ? raw.subtitle.replace(/\r\n/g, "\n").trim().slice(0, 160)
      : fallback.subtitle;
  const subtitleEnabled = bool(raw.subtitleEnabled, true);
  const subtitleLines = clampInt(raw.subtitleLines, 0, 3, 1);
  const subtitleWrap = bool(raw.subtitleWrap, true);
  const autoMode = bool(raw.autoMode, false);
  const columns = clampInt(
    raw.columns,
    PRODUCT_CARD_4_MIN_COLUMNS,
    PRODUCT_CARD_4_MAX_COLUMNS,
    fallback.columns
  );

  const cards: ProductCardSettings[] = [];
  const seen = new Set<string>();
  const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
  for (const entry of rawCards) {
    if (cards.length >= PRODUCT_CARD_4_CARD_SLOTS) break;
    const card = normalizeCard(entry);
    if (!card || seen.has(card.itemId)) continue; // one placement per product
    seen.add(card.itemId);
    cards.push(card);
  }

  return {
    version: 1,
    heading,
    subtitle,
    subtitleEnabled,
    subtitleLines,
    subtitleWrap,
    autoMode,
    columns,
    cards,
  };
}

export function validateProductCards4Draft(value: unknown): string | null {
  if (!value || typeof value !== "object") return "The configuration is not valid.";
  const config = value as Partial<ProductCards4Config>;

  if (typeof config.heading !== "string" || config.heading.trim() === "") {
    return "Main heading is required.";
  }
  if (config.heading.trim().length > 60) {
    return "Main heading must be 60 characters or fewer.";
  }
  if (config.subtitle !== undefined && typeof config.subtitle !== "string") {
    return "Subtitle is not valid.";
  }
  if (typeof config.subtitle === "string" && config.subtitle.length > 160) {
    return "Subtitle must be 160 characters or fewer.";
  }
  if (config.autoMode !== undefined && typeof config.autoMode !== "boolean") {
    return "Auto mode must be on or off.";
  }
  if (config.subtitleLines !== undefined) {
    if (
      typeof config.subtitleLines !== "number" ||
      !Number.isInteger(config.subtitleLines) ||
      config.subtitleLines < 0 ||
      config.subtitleLines > 3
    ) {
      return "Subtitle lines must be 0, 1, 2 or 3.";
    }
  }
  if (config.columns !== undefined) {
    if (
      typeof config.columns !== "number" ||
      !Number.isInteger(config.columns) ||
      config.columns < PRODUCT_CARD_4_MIN_COLUMNS ||
      config.columns > PRODUCT_CARD_4_MAX_COLUMNS
    ) {
      return "This section always uses 1 column.";
    }
  }

  if (!Array.isArray(config.cards)) return "The product list is missing.";
  if (config.cards.length > PRODUCT_CARD_4_CARD_SLOTS) {
    return `Maximum ${PRODUCT_CARD_4_CARD_SLOTS} cards.`;
  }

  const seen = new Set<string>();
  for (const [index, card] of config.cards.entries()) {
    if (!card || typeof card !== "object") return `Card ${index + 1} is not valid.`;
    if (
      typeof card.itemId !== "string" ||
      card.itemId.trim() === ""
    ) {
      return `Card ${index + 1} contains an invalid product.`;
    }
    if (seen.has(card.itemId)) {
      return "A product can only be placed once. Remove the duplicate first.";
    }
    seen.add(card.itemId);
    if (typeof card.badgeText === "string" && card.badgeText.length > 24) {
      return "Badge text must be 24 characters or fewer.";
    }
  }

  return null;
}

/** Canonical comparison for the unsaved-changes state. */
export function productCards4ConfigsEqual(a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(normalizeProductCards4Config(a)) ===
    JSON.stringify(normalizeProductCards4Config(b))
  );
}
