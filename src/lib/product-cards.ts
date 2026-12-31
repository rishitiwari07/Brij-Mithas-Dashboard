/**
 * "Product Cards 1" — the dashboard-managed configuration of the customer
 * app's Popular Picks section.
 *
 * Persistence lives in the existing per-tenant `app_settings` row
 * (`key = home_product_cards_1`), exactly like `user_app_card_order`. The
 * config stores only *presentation* choices and **item ids** — never a copy of
 * the product rows — so the customer app always renders the live `items` table
 * (name, price, image, stock) and the dashboard can never create a duplicate
 * product catalog.
 *
 * Everything here is pure: the server action uses the same validators the UI
 * uses, so a client cannot store an impossible layout.
 */

export const PRODUCT_CARDS_SETTINGS_KEY = "home_product_cards_1";

export const PRODUCT_CARD_MIN_ROWS = 1;
export const PRODUCT_CARD_MAX_ROWS = 4;
export const PRODUCT_CARD_MIN_CARDS_PER_ROW = 1;
/**
 * Up to 10 cards can be requested per row. On a phone the customer card stays
 * at its minimum legible width and the row scrolls past the extra cards, so a
 * high count makes the cards denser without shrinking them into unreadable
 * thumbnails.
 */
export const PRODUCT_CARD_MAX_CARDS_PER_ROW = 10;
export const PRODUCT_CARD_MAX_PRODUCTS_PER_ROW = 10;
/** What a fresh, empty row starts at, and the floor used when seeding. */
export const PRODUCT_CARD_DEFAULT_CARDS_PER_ROW = 3;
export const PRODUCT_CARD_SUBTITLE_LINE_OPTIONS = [0, 1, 2, 3] as const;

export const PRODUCT_CARD_DEFAULT_HEADING = "Popular Picks";
export const PRODUCT_CARD_DEFAULT_SUBTITLE = "Made fresh, just for you";
export const PRODUCT_CARD_DEFAULT_BADGE = "Bestseller";

/** Defaults for the "Trending Now" section (driven by Product Cards 3). */
export const PRODUCT_CARD_TRENDING_DEFAULT_HEADING = "Trending Now";
export const PRODUCT_CARD_TRENDING_DEFAULT_SUBTITLE = "Loved by our guests";

/** Badge presets offered by the editor (text only — never a product field). */
export const PRODUCT_CARD_BADGE_PRESETS = [
  "Bestseller",
  "New Arrival",
  "Top Choice",
  "Special",
  "Popular",
  "Trending",
  "Recommended",
  "Chef's Pick",
  "Must Try",
  "Limited Time",
  "Fan Favourite",
  "Value Pick",
] as const;

/**
 * Auto mode ships a ready-made section: two rows of six cards picked at random
 * from the live menu, each carrying a different badge. The heading and subtitle
 * are never rewritten by it — only the rows and badges are generated.
 */
export const PRODUCT_CARD_AUTO_MODE_ROWS = 2;
export const PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW = 6;

/**
 * Badge tones map onto the customer card's existing translucent pill: the
 * shape, position and typography stay the same, only the tint changes.
 */
export const PRODUCT_CARD_BADGE_TONES = ["dark", "light", "brand"] as const;
export type ProductCardBadgeTone = (typeof PRODUCT_CARD_BADGE_TONES)[number];

export interface ProductCardVisibility {
  name: boolean;
  price: boolean;
  mrp: boolean;
  discount: boolean;
  rating: boolean;
  addToCart: boolean;
}

export interface ProductCardSettings {
  itemId: string;
  badgeEnabled: boolean;
  badgeText: string;
  badgeTone: ProductCardBadgeTone;
  visibility: ProductCardVisibility;
}

export interface ProductCardRow {
  cardsPerRow: number;
  products: ProductCardSettings[];
}

export interface ProductCardsConfig {
  version: 1;
  heading: string;
  subtitle: string;
  subtitleEnabled: boolean;
  subtitleLines: number;
  /** true = wrap naturally, false = truncate with an ellipsis. */
  subtitleWrap: boolean;
  /**
   * When true the editor is locked and the section is generated for the owner:
   * 2 rows × 6 random cards with a different badge each. The generated rows are
   * still stored as normal products, so turning it off keeps the result.
   */
  autoMode: boolean;
  rows: ProductCardRow[];
}

/**
 * Defaults preserve the section the customer app renders today: title,
 * subtitle, two rows. Cards visible per row default to 3 (a readable card at
 * phone widths); the current 2.4-slot rail remains the fallback used when no
 * configuration has ever been saved.
 */
export const DEFAULT_PRODUCT_CARD_VISIBILITY: ProductCardVisibility = {
  name: true,
  price: true,
  mrp: true,
  discount: false,
  rating: true,
  addToCart: true,
};

export function defaultProductCardSettings(itemId: string): ProductCardSettings {
  return {
    itemId,
    badgeEnabled: true,
    badgeText: PRODUCT_CARD_DEFAULT_BADGE,
    badgeTone: "dark",
    visibility: { ...DEFAULT_PRODUCT_CARD_VISIBILITY },
  };
}

export function defaultProductCardsConfig(): ProductCardsConfig {
  return {
    version: 1,
    heading: PRODUCT_CARD_DEFAULT_HEADING,
    subtitle: PRODUCT_CARD_DEFAULT_SUBTITLE,
    subtitleEnabled: true,
    subtitleLines: 1,
    subtitleWrap: true,
    autoMode: false,
    rows: [
      { cardsPerRow: PRODUCT_CARD_DEFAULT_CARDS_PER_ROW, products: [] },
      { cardsPerRow: PRODUCT_CARD_DEFAULT_CARDS_PER_ROW, products: [] },
    ],
  };
}

/**
 * First-run seed: the real catalog (already ordered like the current feed)
 * split across two rows, so the editor opens on the section the customer app
 * shows today instead of an empty grid. Nothing is persisted until Save.
 */
export function seedProductCardsConfig(itemIds: string[]): ProductCardsConfig {
  const config = defaultProductCardsConfig();
  const unique = [...new Set(itemIds.filter((id) => typeof id === "string" && id.trim() !== ""))];
  const picked = unique.slice(0, 12);
  const mid = Math.ceil(picked.length / 2);
  const rows = [picked.slice(0, mid), picked.slice(mid)];
  config.rows = rows.map((rowProducts) => ({
    // "Cards per row" is the row's capacity, so the seed must never open a row
    // holding more products than it can show — otherwise the first edit would
    // hit a full row whose Add Products button refuses to open.
    cardsPerRow: Math.min(
      PRODUCT_CARD_MAX_CARDS_PER_ROW,
      Math.max(PRODUCT_CARD_DEFAULT_CARDS_PER_ROW, rowProducts.length)
    ),
    products: rowProducts.map(defaultProductCardSettings),
  }));
  return config;
}

/** Fisher–Yates over a copy; the RNG is injectable so tests stay deterministic. */
function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Auto mode's generator: randomly picked cards from the live catalog, each
 * finished with a different badge. Heading, subtitle and the other section
 * copy come from [current] unchanged, so switching auto mode on never rewrites
 * what the owner already typed.
 *
 * Product Cards 1 uses the default 2 rows × 6; Product Cards 3 drives the
 * Trending section with a single row of up to 10.
 */
export function autoProductCardsConfig(
  current: ProductCardsConfig,
  itemIds: string[],
  random: () => number = Math.random,
  options: {
    rows?: number;
    cardsPerRow?: number;
  } = {}
): ProductCardsConfig {
  const rowsCount = options.rows ?? PRODUCT_CARD_AUTO_MODE_ROWS;
  const cardsPerRow = options.cardsPerRow ?? PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW;
  const unique = [
    ...new Set(itemIds.filter((id) => typeof id === "string" && id.trim() !== "")),
  ];
  const picked = shuffled(unique, random).slice(0, rowsCount * cardsPerRow);
  // With fewer products than capacity the first row takes the extra one (e.g.
  // 7 → 4/3), so no product is lost and the rows stay balanced.
  const perRow = Math.ceil(picked.length / rowsCount);
  const badges = shuffled(PRODUCT_CARD_BADGE_PRESETS, random);
  const toneOffset = Math.floor(random() * PRODUCT_CARD_BADGE_TONES.length);
  let cardIndex = 0;

  const rows: ProductCardRow[] = Array.from(
    { length: rowsCount },
    (_, rowIndex) => ({
      cardsPerRow,
      products: picked
        .slice(rowIndex * perRow, rowIndex * perRow + perRow)
        .map((itemId) => {
          const index = cardIndex;
          cardIndex += 1;
          return {
            ...defaultProductCardSettings(itemId),
            badgeText: badges[index % badges.length],
            badgeTone:
              PRODUCT_CARD_BADGE_TONES[
                (index + toneOffset) % PRODUCT_CARD_BADGE_TONES.length
              ],
          };
        }),
    })
  );

  return { ...current, autoMode: true, rows };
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
 * product ids are dropped (a product appears at most once), row/card counts
 * are clamped, and a missing heading falls back to the shipped default.
 */
export function normalizeProductCardsConfig(value: unknown): ProductCardsConfig {
  const fallback = defaultProductCardsConfig();
  if (!value || typeof value !== "object") return fallback;

  const raw = value as Record<string, unknown>;
  const heading = cleanText(raw.heading, fallback.heading, 60) || fallback.heading;
  const subtitle = typeof raw.subtitle === "string" ? raw.subtitle.replace(/\r\n/g, "\n").trim().slice(0, 160) : fallback.subtitle;
  const subtitleEnabled = bool(raw.subtitleEnabled, true);
  const subtitleLines = clampInt(raw.subtitleLines, 0, 3, 1);
  const subtitleWrap = bool(raw.subtitleWrap, true);
  const autoMode = bool(raw.autoMode, false);

  const rawRows = Array.isArray(raw.rows) ? raw.rows.slice(0, PRODUCT_CARD_MAX_ROWS) : [];
  const seen = new Set<string>();
  const rows: ProductCardRow[] = [];

  for (const entry of rawRows) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const cardsPerRow = clampInt(
      row.cardsPerRow,
      PRODUCT_CARD_MIN_CARDS_PER_ROW,
      PRODUCT_CARD_MAX_CARDS_PER_ROW,
      fallback.rows[0].cardsPerRow
    );

    const products: ProductCardSettings[] = [];
    const rawProducts = Array.isArray(row.products) ? row.products : [];
    for (const product of rawProducts) {
      if (products.length >= PRODUCT_CARD_MAX_PRODUCTS_PER_ROW) break;
      const card = normalizeCard(product);
      if (!card || seen.has(card.itemId)) continue; // one placement per product
      seen.add(card.itemId);
      products.push(card);
    }

    rows.push({ cardsPerRow, products });
  }

  if (rows.length < PRODUCT_CARD_MIN_ROWS) rows.push(...fallback.rows);

  return {
    version: 1,
    heading,
    subtitle,
    subtitleEnabled,
    subtitleLines,
    subtitleWrap,
    autoMode,
    rows: rows.slice(0, PRODUCT_CARD_MAX_ROWS),
  };
}

/**
 * Strict write validation (the UI and the server action share it). Returns a
 * human-readable error, or null when the draft can be saved.
 */
export function validateProductCardsDraft(value: unknown): string | null {
  if (!value || typeof value !== "object") return "The configuration is not valid.";
  const config = value as Partial<ProductCardsConfig>;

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

  if (!Array.isArray(config.rows) || config.rows.length < PRODUCT_CARD_MIN_ROWS) {
    return "Choose at least one product row.";
  }
  if (config.rows.length > PRODUCT_CARD_MAX_ROWS) {
    return `Maximum ${PRODUCT_CARD_MAX_ROWS} product rows.`;
  }

  const seen = new Set<string>();
  for (const [index, row] of config.rows.entries()) {
    if (!row || typeof row !== "object") return `Row ${index + 1} is not valid.`;
    if (
      typeof row.cardsPerRow !== "number" ||
      !Number.isInteger(row.cardsPerRow) ||
      row.cardsPerRow < PRODUCT_CARD_MIN_CARDS_PER_ROW ||
      row.cardsPerRow > PRODUCT_CARD_MAX_CARDS_PER_ROW
    ) {
      return `Row ${index + 1}: choose 1 to ${PRODUCT_CARD_MAX_CARDS_PER_ROW} cards per row.`;
    }
    if (!Array.isArray(row.products)) return `Row ${index + 1} has no product list.`;
    if (row.products.length > PRODUCT_CARD_MAX_PRODUCTS_PER_ROW) {
      return `Row ${index + 1}: maximum ${PRODUCT_CARD_MAX_PRODUCTS_PER_ROW} products.`;
    }

    for (const product of row.products) {
      if (!product || typeof product.itemId !== "string" || product.itemId.trim() === "") {
        return `Row ${index + 1} contains an invalid product.`;
      }
      if (seen.has(product.itemId)) {
        return "A product can only be placed once. Remove the duplicate first.";
      }
      seen.add(product.itemId);
      if (typeof product.badgeText === "string" && product.badgeText.length > 24) {
        return "Badge text must be 24 characters or fewer.";
      }
    }
  }

  return null;
}

/** Canonical comparison for the unsaved-changes state. */
export function productCardsConfigsEqual(a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(normalizeProductCardsConfig(a)) ===
    JSON.stringify(normalizeProductCardsConfig(b))
  );
}
