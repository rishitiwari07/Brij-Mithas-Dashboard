"use client";

import { RefreshCw } from "lucide-react";

/**
 * Uniform refresh button used across every module screen (Dashboard, Reporting,
 * Orders, Items, Menu, Offers, Reviews…). Same position (top-right of the page
 * header / toolbar) and same style everywhere: outline pill with the
 * `Refresh` label, spinning icon while refreshing.
 */
export default function RefreshButton({
  onClick,
  refreshing = false,
}: {
  onClick: () => void;
  refreshing?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={refreshing}
      aria-label="Refresh"
      className="inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-[13px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-full transition-colors disabled:opacity-50"
    >
      {refreshing ? (
        <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
      ) : (
        <RefreshCw className="w-4 h-4" />
      )}
      Refresh
    </button>
  );
}
