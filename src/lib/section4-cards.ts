/**
 * Section 4 — the promotional card strip shown at the end of the User App
 * home feed. The dashboard owns each card's title, image and tab assignment;
 * the app fetches them and falls back to bundled demo content when unset.
 *
 * At least [SECTION4_MIN_CARDS] cards are required; more can be added. A card
 * either shows on every tab (`assignAllTabs`) or only on the tabs in
 * [Section4CardConfig.tabIds].
 */
export const SECTION4_CARDS_SETTINGS_KEY = "user_app_section_4_cards";

/** The lowest allowed number of cards (the original four built-in slots). */
export const SECTION4_MIN_CARDS = 4;

export type Section4Slot = "halloween" | "gourmet" | "bestsellers" | "under99";

export const SECTION4_CARD_SLOTS: Section4Slot[] = [
  "halloween",
  "gourmet",
  "bestsellers",
  "under99",
];

export const SECTION4_DEFAULT_TITLES: Record<Section4Slot, string> = {
  halloween: "Halloween Specials",
  gourmet: "Gourmet",
  bestsellers: "Bestsellers",
  under99: "Under ₹99",
};

export interface Section4CardConfig {
  /** Stable id — the UI keys cards and uploads by this. */
  id: string;
  /** Original built-in slot (legacy + demo fallback key). Null for added cards. */
  slot?: Section4Slot | null;
  title: string;
  imageUrl: string;
  objectKey: string | null;
  /** True = shows on every tab (tabIds ignored). */
  assignAllTabs: boolean;
  tabIds: string[];
  /** Menu item ids linked to this card. A product may appear on many cards. */
  productIds: string[];
}

export interface Section4CardsConfig {
  version: 2;
  cards: Section4CardConfig[];
}

/** Short unique id for new cards (server + client safe). */
export function uid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newSection4Card(slot?: Section4Slot): Section4CardConfig {
  return {
    id: uid(),
    slot: slot ?? null,
    title: slot ? SECTION4_DEFAULT_TITLES[slot] : "",
    imageUrl: "",
    objectKey: null,
    assignAllTabs: true,
    tabIds: [],
    productIds: [],
  };
}

export function emptySection4CardsConfig(): Section4CardsConfig {
  return {
    version: 2,
    cards: SECTION4_CARD_SLOTS.map((slot) => newSection4Card(slot)),
  };
}

function parseTabIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim());
}

/**
 * Tolerant reader: accepts both the legacy v1 shape (fixed slot order, no tab
 * assignment) and the v2 shape (flexible, tab-assigned cards). Always returns
 * at least [SECTION4_MIN_CARDS] cards — missing slots are padded with defaults.
 */
export function normalizeSection4CardsConfig(value: unknown): Section4CardsConfig {
  const empty = emptySection4CardsConfig();
  if (!value || typeof value !== "object") return empty;

  const rawCards = Array.isArray((value as { cards?: unknown }).cards)
    ? (value as { cards: unknown[] }).cards
    : [];

  const parsed: Section4CardConfig[] = [];
  const slotsUsed = new Set<Section4Slot>();
  for (const entry of rawCards) {
    if (!entry || typeof entry !== "object") continue;
    const card = entry as Record<string, unknown>;
    const rawSlot = typeof card.slot === "string" ? card.slot.trim() : "";
    const slot = SECTION4_CARD_SLOTS.includes(rawSlot as Section4Slot)
      ? (rawSlot as Section4Slot)
      : null;
    const title =
      typeof card.title === "string" && card.title.trim()
        ? card.title.trim()
        : (slot ? SECTION4_DEFAULT_TITLES[slot] : "");
    const imageUrl = typeof card.imageUrl === "string" ? card.imageUrl.trim() : "";
    const objectKey =
      typeof card.objectKey === "string" && card.objectKey.trim()
        ? card.objectKey.trim()
        : null;
    parsed.push({
      id:
        typeof card.id === "string" && card.id.trim() ? card.id.trim() : uid(),
      slot,
      title,
      imageUrl,
      objectKey,
      assignAllTabs: card.assignAllTabs !== false,
      tabIds: parseTabIds(card.tabIds),
      productIds: parseTabIds(card.productIds),
    });
    if (slot) slotsUsed.add(slot);
  }

  // Pad up to the minimum with unused built-in slots, then generic blanks.
  for (const slot of SECTION4_CARD_SLOTS) {
    if (parsed.length >= SECTION4_MIN_CARDS) break;
    if (slotsUsed.has(slot)) continue;
    parsed.push(newSection4Card(slot));
    slotsUsed.add(slot);
  }
  while (parsed.length < SECTION4_MIN_CARDS) {
    parsed.push(newSection4Card());
  }

  return { version: 2, cards: parsed };
}
