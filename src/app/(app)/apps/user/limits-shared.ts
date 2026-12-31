/**
 * Shared Limits config types + defaults. This file is client-safe (no
 * `"use server"`), so both the server actions and the page can import the
 * same plain values without Next.js turning them into server references.
 */

export interface LimitsConfig {
  /** Maximum quantity a customer may add of any single product. */
  maxQuantityPerItem: number;
  /** COD is offered only when the order total is at most this amount. */
  codMaxAmount: number;
  /** Whether Cash on Delivery itself is available at all. */
  codEnabled: boolean;
  updatedAt?: string;
}

export const DEFAULT_LIMITS: LimitsConfig = {
  maxQuantityPerItem: 10,
  codMaxAmount: 5000,
  codEnabled: true,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(max, Math.max(min, value)));
}

export function parseLimits(value: unknown): LimitsConfig {
  const cfg = DEFAULT_LIMITS;
  if (!value || typeof value !== "object") return cfg;
  const v = value as Record<string, unknown>;
  const maxQuantityPerItem = clampInt(v.maxQuantityPerItem, cfg.maxQuantityPerItem, 1, 99);
  const codMaxAmount = clampInt(v.codMaxAmount, cfg.codMaxAmount, 0, 10_000_000);
  const codEnabled = v.codEnabled !== false;
  return { maxQuantityPerItem, codMaxAmount, codEnabled };
}
