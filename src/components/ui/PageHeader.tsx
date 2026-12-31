"use client";

import { memo, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  /** Preferred name (Super Admin parity). */
  description?: string;
  /** Legacy alias kept so existing call sites keep working. */
  subtitle?: string;
  /** Preferred name (Super Admin parity). */
  actions?: ReactNode;
  /** Legacy alias kept so existing call sites keep working. */
  right?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * Module page header — one pattern for every screen:
 *
 *   Module title
 *   Short description                       [Primary action]
 *
 * Same title scale (28px) and spacing as Super Admin's PageHeader, so a page
 * never invents its own heading size or action alignment.
 */
export const PageHeader = memo(function PageHeader({
  title,
  description,
  subtitle,
  actions,
  right,
  children,
  className,
}: PageHeaderProps) {
  const desc = description ?? subtitle;
  const actionSlot = actions ?? right;
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-ink">{title}</h1>
        {desc && <p className="mt-1.5 text-[14.5px] text-muted">{desc}</p>}
      </div>
      {actionSlot && <div className="flex flex-wrap items-center gap-2.5">{actionSlot}</div>}
      {children}
    </div>
  );
});
