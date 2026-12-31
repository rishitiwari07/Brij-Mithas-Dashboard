/**
 * "Product Cards 2" — the dashboard-managed configuration of a second
 * customer-app section. It reuses the Product Cards 1 card design and size,
 * but the owner decides only how many **columns** the section uses (there is
 * no row editor), and auto mode generates 9 vertical cards at random.
 *
 * Persistence lives in the existing per-tenant `app_settings` row
 * (`key = home_product_cards_2`), exactly like `home_product_cards_1`. The
 * config stores only *presentation* choices and **item ids** — never a copy of
 * the product rows — so the customer app always renders the live `items`
 * table and the dashboard can never create a duplicate product catalog.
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

export const PRODUCT_CARDS_2_SETTINGS_KEY = "home_product_cards_2";

/**
 * Default copy matches the "Explore Our Menu" section the customer app ships:
 * this section renders its cards in the same style, so it opens with Explore's
 * own heading and subtitle.
 */
export const PRODUCT_CARD_2_DEFAULT_HEADING = "Explore Our Menu";
export const PRODUCT_CARD_2_DEFAULT_SUBTITLE = "Discover something delicious today";

/**
 * The section's layout is hardcoded to a single column — like Explore Our
 * Menu, cards stack vertically one under the other. There is no dashboard
 * choice; the field stays for stored-value compatibility and always
 * normalizes to 1.
 */
export const PRODUCT_CARD_2_MIN_COLUMNS = 1;
export const PRODUCT_CARD_2_MAX_COLUMNS = 1;
export const PRODUCT_CARD_2_DEFAULT_COLUMNS = 1;
/** Fixed capacity: the section holds up to 9 vertical cards. */
export const PRODUCT_CARD_2_CARD_SLOTS = 9;

export interface ProductCards2Config {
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
  /** Fixed at 1: cards stack vertically one under the other, like Explore Our
   * Menu. Kept for stored-value compatibility; every read normalizes it to 1.
   */
  columns: number;
  /** Flat list of placements, in render order (max 9). */
  cards: ProductCardSettings[];
}

/**
 * Defaults match the "Explore Our Menu" section copy with a single column (cards
 * stack vertically like Explore) and no products until the owner saves.
 */
export function defaultProductCards2Config(): ProductCards2Config {
  return {
    version: 1,
    heading: PRODUCT_CARD_2_DEFAULT_HEADING,
    subtitle: PRODUCT_CARD_2_DEFAULT_SUBTITLE,
    subtitleEnabled: true,
    subtitleLines: 1,
    subtitleWrap: true,
    autoMode: false,
    columns: PRODUCT_CARD_2_DEFAULT_COLUMNS,
    cards: [],
  };
}

/**
 * First-run seed: the first nine real catalog items (already ordered like the
 * current feed) become the initial cards, so the editor opens on a section the
 * customer app can render instead of an empty grid. Nothing is persisted until
 * Save.
 */
export function seedProductCards2Config(itemIds: string[]): ProductCards2Config {
  const config = defaultProductCards2Config();
  const unique = [
    ...new Set(
      itemIds.filter((id) => typeof id === "string" && id.trim() !== "")
    ),
  ];
  config.cards = unique.slice(0, PRODUCT_CARD_2_CARD_SLOTS).map(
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

/**
 * Auto mode builds the whole section: 9 random cards, each with a different
 * badge, keeping the heading/subtitle/columns the owner already typed. Other
 * section copy come from [current] unchanged, so switching auto mode on never
 * rewrites what the owner already wrote.
 */
export function autoProductCards2Config(
  current: ProductCards2Config,
  itemIds: string[],
  random: () => number = Math.random
): ProductCards2Config {
  const unique = [
    ...new Set(
      itemIds.filter((id) => typeof id === "string" && id.trim() !== "")
    ),
  ];
  const picked = shuffled(unique, random).slice(
    0,
    PRODUCT_CARD_2_CARD_SLOTS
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

/**
 * Turns any stored value into a renderable configuration. Unknown/duplicate
 * product ids are dropped (a product appears at most once), the column count is
 * clamped, the card list is capped at 9, and a missing heading falls back to
 * the shipped default.
 */
export function normalizeProductCards2Config(value: unknown): ProductCards2Config {
  const fallback = defaultProductCards2Config();
  if (!value || typeof value !== "object") return fallback;

  const raw = value as Record<string, unknown>;

  const heading = cleanText(raw.heading, fallback.heading, 60) || fallback.heading;
  const subtitle =
    typeof raw.subtitle === "string"
      ? raw.subtitle.replace(/\r\n/g, "\n").trim().slice(0, 160)
      : fallback.subtitle;  const subtitleEnabled = bool(raw.subtitleEnabled, true);
  const subtitleLines = clampInt(raw.subtitleLines, 0, 3, 1);
  const subtitleWrap = bool(raw.subtitleWrap, true);
  const autoMode = bool(raw.autoMode, false);
  const columns = clampInt(
    raw.columns,
    PRODUCT_CARD_2_MIN_COLUMNS,
    PRODUCT_CARD_2_MAX_COLUMNS,
    fallback.columns
  );

  const cards: ProductCardSettings[] = [];
  const seen = new Set<string>();
  const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
  for (const entry of rawCards) {
    if (cards.length >= PRODUCT_CARD_2_CARD_SLOTS) break;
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

/**
 * Strict write validation (the UI and the server action share it). Returns a
 * human-readable error, or null when the draft can be saved.
 */
export function validateProductCards2Draft(value: unknown): string | null {
  if (!value || typeof value !== "object") return "The configuration is not valid.";
  const config = value as Partial<ProductCards2Config>;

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
      config.columns < PRODUCT_CARD_2_MIN_COLUMNS ||
      config.columns > PRODUCT_CARD_2_MAX_COLUMNS
    ) {
      return `Choose 1 to ${PRODUCT_CARD_2_MAX_COLUMNS} columns.`;
    }
  }

  if (!Array.isArray(config.cards)) return "The product list is missing.";
  if (config.cards.length > PRODUCT_CARD_2_CARD_SLOTS) {
    return `Maximum ${PRODUCT_CARD_2_CARD_SLOTS} cards.`;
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
export function productCards2ConfigsEqual(a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(normalizeProductCards2Config(a)) ===
    JSON.stringify(normalizeProductCards2Config(b))
  );
}
