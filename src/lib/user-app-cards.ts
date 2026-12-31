/**
 * The reorderable cards on `/apps/user` (the User App configuration hub).
 *
 * Same rule as the dashboard: the saved order stores these ids — never the
 * titles and never an array index — so renaming a card or inserting one in the
 * default list cannot shuffle a layout that is already saved.
 */
import { isValidCardOrder, normalizeCardOrder } from "./card-order.ts";

export const USER_APP_CARD_IDS = [
  "home_banners",
  "promotional_banner",
  "section_1",
  "section_2",
  "section_4",
  "section_5",
  "section_6",
  "section_7",
  "delivery_charges",
  "taxes",
  "limits",
] as const;

export type UserAppCardId = (typeof USER_APP_CARD_IDS)[number];

export const DEFAULT_USER_APP_CARD_ORDER: readonly UserAppCardId[] = USER_APP_CARD_IDS;

export const USER_APP_CARD_TITLES: Record<UserAppCardId, string> = {
  home_banners: "Hero Section",
  promotional_banner: "Section 3",
  section_1: "Section 1",
  section_2: "Section 2",
  section_4: "Section 4",
  section_5: "Section 5",
  section_6: "Section 6",
  section_7: "Section 7",
  delivery_charges: "Delivery Charges",
  taxes: "Taxes",
  limits: "Limits",
};

export function normalizeUserAppCardOrder(value: unknown): UserAppCardId[] {
  return normalizeCardOrder(value, USER_APP_CARD_IDS);
}

export function isValidUserAppCardOrder(value: unknown): value is UserAppCardId[] {
  return isValidCardOrder(value, USER_APP_CARD_IDS);
}
