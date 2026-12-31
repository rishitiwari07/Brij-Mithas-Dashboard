// Shared Section 3 (promotional banners) auto-scroll types and helpers.
//
// Kept out of `promotional-banner-actions.ts` because that file is a
// `"use server"` module: every runtime export there must be an async server
// action, so constants and sync helpers live here instead.

/** Section 3 auto-scroll settings (global for the section). */
export interface Section3Settings {
  autoSlideEnabled: boolean;
  /** One of the allowed interval values (seconds). */
  slideIntervalSeconds: number;
}

export const SECTION3_INTERVAL_OPTIONS = [3, 4, 5, 7, 10, 15] as const;
export const SECTION3_SETTINGS_KEY = "user_app_section_3";

export function defaultSection3Settings(): Section3Settings {
  return { autoSlideEnabled: true, slideIntervalSeconds: 4 };
}

/** Tolerant reader for stored auto-scroll settings (unknown values fall back). */
export function normalizeSection3Settings(value: unknown): Section3Settings {
  const base = defaultSection3Settings();
  if (!value || typeof value !== "object") return base;
  const obj = value as Record<string, unknown>;
  const interval =
    typeof obj.slideIntervalSeconds === "number"
      ? obj.slideIntervalSeconds
      : Number(obj.slideIntervalSeconds ?? 0);
  return {
    autoSlideEnabled: obj.autoSlideEnabled !== false,
    slideIntervalSeconds: SECTION3_INTERVAL_OPTIONS.includes(
      interval as (typeof SECTION3_INTERVAL_OPTIONS)[number]
    )
      ? interval
      : base.slideIntervalSeconds,
  };
}
