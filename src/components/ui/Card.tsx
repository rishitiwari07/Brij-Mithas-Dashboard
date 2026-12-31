"use client";

import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Sparkline } from "@/components/charts/Sparkline";
import { cn } from "@/lib/utils";

export const TONE_COLORS: Record<string, string> = {
  brand: "#6D28D9",
  red: "#E11D48",
  purple: "#7C3AED",
  orange: "#D97706",
  green: "#16A34A",
  blue: "#2563EB",
  pink: "#C026D3",
  teal: "#0E7490",
  gray: "#A1A1AA",
};

export function Card({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-3xl border border-line bg-surface neo-2", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({
  icon: Icon,
  iconTone = "brand",
  title,
  right,
  className,
}: {
  icon?: React.ComponentType<{ size?: number | string }>;
  iconTone?: string;
  title: string;
  right?: ReactNode;
  className?: string;
}) {
  const color = TONE_COLORS[iconTone] ?? TONE_COLORS.brand;
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 pt-5 pb-1", className)}>
      <div className="flex items-center gap-2.5">
        {Icon && (
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `color-mix(in srgb, ${color} 12%, var(--surface))`,
              color,
            }}
          >
            <Icon size={17} />
          </span>
        )}
        <h3 className="text-[15px] font-bold tracking-tight text-ink">{title}</h3>
      </div>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------------
// KPI number interpolation: values tween when the data changes instead of
// hard-swapping (0 → 24 counts up smoothly). The first render always equals
// the incoming string exactly, so SSR/hydration match is preserved.
// ---------------------------------------------------------------------
const countFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

function parseCount(value: string): { prefix: string; base: number; suffix: string; grouped: boolean } | null {
  const m = value.match(/^([^0-9]*)(-?[\d,]+)(.*)$/);
  if (!m) return null;
  const base = Number(m[2].replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  return { prefix: m[1], base, suffix: m[3], grouped: m[2].includes(",") };
}

function useAnimatedCount(target: number, grouped: boolean): string {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);
  const rafRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    const reduce = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || from === target) {
      fromRef.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const dur = 480;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = p === 1 ? target : Math.round(from + (target - from) * eased);
      fromRef.current = v;
      setShown(v);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target]);

  return grouped ? countFormatter.format(shown) : String(shown);
}

/**
 * KPI card — reference layout: circular icon + label on top, large metric in
 * the middle, trend + comparison at the bottom. Only the icon / trend carry
 * semantic colour; the surface stays white.
 */
export const StatCard = memo(function StatCard({
  title,
  value,
  icon: Icon,
  tone = "brand",
  delta,
  deltaLabel = "vs previous period",
  spark,
  className,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ size?: number | string }>;
  tone?: string;
  delta?: number;
  deltaLabel?: string;
  spark?: number[];
  className?: string;
}) {
  const color = TONE_COLORS[tone] ?? TONE_COLORS.brand;
  const up = (delta ?? 0) >= 0;
  const parsed = parseCount(value);
  const animated = useAnimatedCount(parsed ? parsed.base : 0, parsed?.grouped ?? false);
  const display = parsed ? `${parsed.prefix}${animated}${parsed.suffix}` : value;
  return (
    <div
      className={cn(
        "neo-card group relative rounded-3xl border border-line bg-surface p-5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-150 group-hover:scale-105"
            style={{ background: `color-mix(in srgb, ${color} 12%, var(--surface))`, color }}
          >
            <Icon size={20} />
          </span>
          <span className="truncate text-[13.5px] font-semibold text-ink2">{title}</span>
        </div>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-muted transition-colors duration-150 group-hover:border-brandline group-hover:bg-brandsoft group-hover:text-brand">
          <ArrowUpRight size={14} />
        </span>
      </div>

      <div className="mt-4 text-[28px] leading-none font-bold tracking-tight text-ink">{display}</div>

      <div className="mt-3 flex items-end justify-between gap-3">
        {delta !== undefined && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-[13px] font-bold",
                up ? "text-success" : "text-danger"
              )}
            >
              {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {up ? "+" : ""}
              {delta}%
            </span>
            <span className="truncate text-xs text-muted">{deltaLabel}</span>
          </div>
        )}
        {spark && spark.length > 1 && (
          <div className="w-[92px] shrink-0 opacity-90">
            <Sparkline data={spark} color={color} height={34} />
          </div>
        )}
      </div>
    </div>
  );
});