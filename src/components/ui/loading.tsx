"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Restaurant Dashboard loading design system.
 *
 * Every primitive reuses the existing `.skeleton` pulse plus an optional
 * horizontal shimmer sweep. All animations are CSS-only and are disabled by
 * `prefers-reduced-motion` (defined below and respected via the global CSS).
 */

/**
 * The shimmer keyframes live in `globals.css` (single global copy). This
 * component is kept as a no-op marker for callers that previously injected
 * inline styles.
 */
export function ShimmerStyles() {
  return null;
}

export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={cn("skeleton rounded-md", className)} style={style} aria-hidden="true" />
  );
}

export function SkeletonText({
  lines = 1,
  widths,
  className,
}: {
  lines?: number;
  widths?: Array<string | number>;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="skeleton h-3.5 rounded-md"
          style={{
            width: widths?.[i] ?? "100%",
          }}
        />
      ))}
    </div>
  );
}

export function SkeletonAvatar({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("skeleton shrink-0 rounded-full", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function SkeletonButton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-9 w-28 rounded-full", className)} aria-hidden="true" />;
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn("rounded-3xl border border-line bg-surface neo-2 p-5", className)}
      aria-hidden="true"
    >
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-4 h-24 w-full" />
      <SkeletonText lines={2} className="mt-4" widths={["90%", "60%"]} />
    </div>
  );
}

export function SkeletonTable({
  rows = 6,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div className={cn("rounded-3xl border border-line bg-surface neo-2 p-5", className)} aria-hidden="true">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
      <div className="mt-5 space-y-3">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols }, (_, i) => (
            <Skeleton key={i} className="h-3 w-3/4" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
            {Array.from({ length: cols }, (_, c) => (
              <Skeleton
                key={c}
                className="h-4"
                style={{ width: c === 0 ? "70%" : "90%" }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Skeleton for a table BODY — used when the table header/filters are already
 * rendered and only the rows are loading (initial load inside an existing
 * table surface). Never clears existing rows during refresh.
 */
export function TableRowsSkeleton({
  rows = 6,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3 p-2", className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className="h-4" style={{ width: c === 0 ? "70%" : "90%" }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({
  rows = 5,
  avatar = true,
  className,
}: {
  rows?: number;
  avatar?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          {avatar && <SkeletonAvatar size={36} />}
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart({ height = 252, className }: { height?: number; className?: string }) {
  return (
    <div className={cn("rounded-3xl border border-line bg-surface neo-2 p-5", className)} aria-hidden="true">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <div className="mt-4 flex items-end gap-3" style={{ height }}>
        {[35, 55, 42, 70, 50, 82, 62, 74, 45, 88, 58, 66].map((h, i) => (
          <div key={i} className="skeleton flex-1 rounded-t-lg" style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mt-4 flex justify-between">
        <Skeleton className="h-3 w-10" />
        <Skeleton className="h-3 w-10" />
        <Skeleton className="h-3 w-10" />
        <Skeleton className="h-3 w-10" />
      </div>
    </div>
  );
}

export function WidgetSkeleton({
  titleWidth = "w-32",
  children,
  className,
}: {
  titleWidth?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-3xl border border-line bg-surface neo-2 p-5", className)} aria-hidden="true">
      <Skeleton className={cn("h-4", titleWidth)} />
      <div className="mt-4">{children ?? <Skeleton className="h-24 w-full" />}</div>
    </div>
  );
}

/**
 * Content-aware page skeleton for INITIAL loads only. Never render this while
 * data is already on screen — keep existing content and use [TopProgressBar]
 * or a widget-level skeleton for refreshes.
 */
export function PageSkeleton({
  variant = "table",
  rows = 6,
  cols = 4,
  titleWidth = "w-64",
  className,
}: {
  variant?: "table" | "list" | "detail" | "form" | "cards";
  rows?: number;
  cols?: number;
  titleWidth?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-5", className)} aria-busy="true" aria-label="Loading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className={cn("h-7", titleWidth)} />
          <Skeleton className="h-3.5 w-80 max-w-full" />
        </div>
        <SkeletonButton />
      </div>

      {variant === "table" && <SkeletonTable rows={rows} cols={cols} />}
      {variant === "list" && <SkeletonList rows={rows} />}
      {variant === "cards" && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}
      {variant === "detail" && (
        <div className="space-y-5">
          <div className="flex items-center gap-4 rounded-3xl border border-line bg-surface neo-2 p-6">
            <SkeletonAvatar size={64} />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-3.5 w-80 max-w-full" />
            </div>
            <SkeletonButton />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        </div>
      )}
      {variant === "form" && (
        <div className="max-w-3xl space-y-5">
          <div className="rounded-3xl border border-line bg-surface neo-2 p-6">
            <Skeleton className="h-5 w-40" />
            <div className="mt-6 space-y-5">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i}>
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="mt-2 h-10 w-full rounded-xl" />
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <SkeletonButton />
              <SkeletonButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Thin linear progress bar for BACKGROUND refresh (data already on screen).
 * Indeterminate by default — never invent a percentage for a normal request.
 * Render it at the top of the content area; it does not cover or block the
 * page, and it hides smoothly on completion.
 */
export function TopProgressBar({
  active,
  className,
}: {
  active: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn("relative h-0.5 w-full overflow-hidden", className)}
      role="progressbar"
      aria-label="Refreshing"
      aria-hidden={!active}
    >
      {active && (
        <>
          <div className="absolute inset-0 bg-line" />
          <div className="sk-topbar-indet absolute inset-y-0 w-2/5 bg-primary" style={{ animation: "sk-topbar 1.1s ease-in-out infinite" }} />
        </>
      )}
    </div>
  );
}

/** Three subtle animated dots for compact/inline lookups. */
export function LoadingDots({
  label = "Loading",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-current", className)} role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="sk-dot inline-block h-1 w-1 rounded-full bg-current"
          style={{ animation: `sk-dot 1.2s ${i * 0.16}s ease-in-out infinite` }}
        />
      ))}
    </span>
  );
}

/** Inline loading label with dots (small widget operations). */
export function InlineLoading({
  label = "Loading",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[12px] text-muted", className)}>
      {label}
      <LoadingDots label={label} />
    </span>
  );
}
