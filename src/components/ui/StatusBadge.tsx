"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "green" | "red" | "orange" | "blue" | "purple" | "gray";

export function Badge({
  tone = "gray",
  children,
  dot,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap",
        `tone-${tone}`,
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

export const pretty = (v: string) =>
  v
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Status vocabulary used by this dashboard's records; anything else is gray. */
const STATUS_TONE: Record<string, Tone> = {
  active: "green",
  disabled: "gray",
  deactivated: "orange",
};

export function StatusBadge({ value, label, dot }: { value: string; label?: string; dot?: boolean }) {
  return (
    <Badge tone={STATUS_TONE[value] ?? "gray"} dot={dot}>
      {label ?? pretty(value)}
    </Badge>
  );
}
