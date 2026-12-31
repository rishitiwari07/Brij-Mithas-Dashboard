"use client";

import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import RefreshButton from "@/components/ui/RefreshButton";

export default function MenuHeader({
  onCreateMenu,
  onRefresh,
  refreshing,
}: {
  // Omitted for a `view`-only member, which hides the button.
  onCreateMenu?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <PageHeader
      title="Online Menu"
      description="Manage your Brij Mithas online store menus and categories. Separate from POS."
      actions={
        <>
          {onRefresh && <RefreshButton onClick={onRefresh} refreshing={refreshing} />}
          {onCreateMenu && (
            <button
              onClick={onCreateMenu}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              Create Menu
            </button>
          )}
        </>
      }
    />
  );
}
