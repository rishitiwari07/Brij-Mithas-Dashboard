"use client";

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SkeletonPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-page">
      <div className="anim-pulse">
        <div className="h-10 w-48 rounded-lg skeleton" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full max-w-[1560px] px-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 rounded-3xl border border-line bg-surface neo-2 skeleton" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full max-w-[1560px] px-4">
        {[1, 2].map((i) => (
          <div key={i} className="h-80 rounded-3xl border border-line bg-surface neo-2 skeleton" />
        ))}
      </div>
    </div>
  );
}

/**
 * The single Restaurant Dashboard empty-state presentation.
 *
 * Matches the Coupons reference: a muted circular icon, a bold title, a muted
 * supporting line and an optional action row — centred, never floating loose on
 * the page. It is the *inner* content only: a table/list module places it inside
 * its own table/content container, a card/grid module places it inside a Card.
 *
 * `variant` controls density (compact for table cells, large for report
 * surfaces); `minHeight` lets comparable contexts share a vertical rhythm.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  minHeight,
  variant = "default",
  className,
}: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  title: string;
  description?: string;
  /** Primary call to action (reuse an existing module action). */
  action?: ReactNode;
  /** Optional secondary call to action. */
  secondaryAction?: ReactNode;
  /** Minimum block height, e.g. `260` or `"300px"`. */
  minHeight?: number | string;
  variant?: "compact" | "default" | "large";
  className?: string;
}) {
  const iconBox =
    variant === "compact" ? "h-10 w-10" : variant === "large" ? "h-14 w-14" : "h-12 w-12";
  const iconSize = variant === "compact" ? 18 : variant === "large" ? 24 : 20;
  const pad = variant === "compact" ? "py-10" : variant === "large" ? "py-20" : "py-16";

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 text-center",
        pad,
        className
      )}
      style={minHeight !== undefined ? { minHeight } : undefined}
    >
      <div className={cn("flex items-center justify-center rounded-full bg-surface3", iconBox)}>
        <Icon size={iconSize} className="text-text-muted" />
      </div>
      <p className="mt-3 text-[13px] font-semibold text-text-primary">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-[12px] text-text-muted">{description}</p>
      )}
      {(action || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  action,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 p-8 text-center", className)}>
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </svg>
      </div>
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      {description && <p className="text-[13px] text-muted max-w-sm">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function LoadingState({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const widths = {
    sm: "w-24",
    md: "w-40",
    lg: "w-56",
  };
  // Non-circular content placeholder: a shimmer bar matching the surface.
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      aria-busy="true"
      aria-label="Loading"
    >
      <div className={cn("h-3.5 rounded-full skeleton sk-shimmer", widths[size])} />
    </div>
  );
}