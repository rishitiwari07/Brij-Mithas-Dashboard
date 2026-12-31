"use client";

import type { PermissionLevel } from "@/types/items";
import type { PermissionGroupData } from "./types";
import { countEnabled } from "./types";
import PermissionLevelSelector from "./PermissionLevelSelector";

/**
 * One group of pages with its own enabled counter, on the shared card
 * material (rounded-2xl, `border-line`, `surface2` header) — same group
 * presentation as Super Admin's page-access matrix.
 */
export default function PermissionGroup({
  group,
  permissions,
  onPermissionChange,
}: {
  group: PermissionGroupData;
  permissions: Record<string, PermissionLevel>;
  onPermissionChange: (page: string, level: PermissionLevel) => void;
}) {
  const enabled = countEnabled(permissions, group.pages);

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface2/60 px-4 py-2.5">
        <h4 className="text-[11px] font-bold tracking-wider text-muted uppercase">
          {group.title}
        </h4>
        <span className="text-[11px] font-semibold text-muted">
          {enabled}/{group.pages.length} enabled
        </span>
      </header>

      <div className="divide-y divide-line/70">
        {group.pages.map((page) => (
          <div
            key={page}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 transition-colors hover:bg-surface2/40"
          >
            <span className="min-w-0 truncate text-[13px] font-semibold text-ink">
              {page}
            </span>
            <PermissionLevelSelector
              value={permissions[page] || "none"}
              onChange={(level) => onPermissionChange(page, level)}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
