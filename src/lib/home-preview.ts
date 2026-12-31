/**
 * Shared types for the Hero Section page's **Live Preview**.
 *
 * The preview renders the customer app's home hero exactly as the drafts on the
 * page currently stand — global hero/banners, the tab bar, per-tab overrides,
 * carousel behaviour and search suggestions. Those drafts live in separate
 * panels, so each panel reports its live state through these shapes and the
 * preview composes them. Nothing here touches the database.
 */

import type { CarouselSettings, MediaType } from "@/lib/home-banners-shared";

/** Key for the global (fallback) carousel row in a scope map. */
export const PREVIEW_GLOBAL_SCOPE = "__global__";

/** Hero background + header colours, as the customer app paints them. */
export interface PreviewHero {
  mediaType: MediaType;
  colorHex: string;
  /** Colour of the header band behind the tabs. Empty = built-in maroon. */
  tabColor: string;
  /** Colour of the tab names + icons. Empty = picked for contrast. */
  tabsTextColor: string;
  locationIconColor: string;
  locationTextColor: string;
  iconButtonsColor: string;
  mediaUrl: string;
}

/** One promotional banner below the search bar. */
export interface PreviewBanner {
  id: string;
  mediaType: MediaType;
  colorHex: string | null;
  mediaUrl: string;
}

/** One tab in the customer app's tab bar. */
export interface PreviewTab {
  id: string;
  name: string;
  /** Whatever `home_tabs.emoji` holds (emoji, Lucide name, SVG, URL). */
  icon: string;
  /** Per-tab colour; null = built-in palette. */
  color: string | null;
}

/** A tab's own hero + banner override (from `home_tab_configs`). */
export interface PreviewTabStyle {
  hero: PreviewHero;
  banner: PreviewBanner | null;
}

/** Effective carousel settings, keyed by tab id (or `PREVIEW_GLOBAL_SCOPE`). */
export type PreviewCarouselMap = Record<string, CarouselSettings>;
