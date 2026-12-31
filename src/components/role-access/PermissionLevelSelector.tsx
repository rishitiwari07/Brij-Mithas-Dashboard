"use client";

import type { PermissionLevel } from "@/types/items";
import { cn } from "@/lib/utils";
import { PERMISSION_LEVELS } from "./types";

/**
 * Segmented None / View / Edit / Manager control.
 *
 * Same surface as Super Admin's picker: a soft premium track with the selected
 * option raised as a filled brand pill. `value` is `null` when the pages hold a
 * mix of levels — nothing is highlighted then, so the control never implies a
 * state that isn't there.
 */
export default function PermissionLevelSelector({
  value,
  onChange,
  className,
}: {
  value: PermissionLevel | null;
  onChange: (level: PermissionLevel) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      className={cn(
        "inline-flex shrink-0 gap-0.5 rounded-full border border-line bg-surface3 p-0.5",
        className
      )}
    >
      {PERMISSION_LEVELS.map((lvl) => {
        const active = value === lvl.value;
        return (
          <button
            key={lvl.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(lvl.value)}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-150 outline-none focus-visible:ring-4 focus-visible:ring-brand/25",
              active
                ? "bg-brand text-white shadow-[0_4px_10px_-6px_rgba(109,40,217,0.7)]"
                : "text-muted hover:bg-surface hover:text-ink"
            )}
          >
            {lvl.label}
          </button>
        );
      })}
    </div>
  );
}
