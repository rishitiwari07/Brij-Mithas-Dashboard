"use client";

import Link from "next/link";
import { Upload, Utensils, Plus } from "lucide-react";
import { PageHeader as SharedPageHeader } from "@/components/ui/PageHeader";
import { Btn } from "@/components/ui/Btn";
import RefreshButton from "@/components/ui/RefreshButton";

// Secondary actions share the Btn `outline` treatment; the Link variant keeps
// the same classes because it navigates instead of firing an action.
const outlineLink =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-line bg-glass px-4 text-sm font-semibold text-ink transition-all duration-150 hover:border-line2 hover:bg-surface3 focus-visible:ring-4 focus-visible:ring-coral/25 outline-none";

export default function PageHeader({
  onAddItem,
  onBulkUpload,
  onRefresh,
  refreshing,
  className,
}: {
  // Left out for a member with `view` only: the page hides what the server
  // action would refuse anyway.
  onAddItem?: () => void;
  onBulkUpload?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  className?: string;
}) {
  return (
    <SharedPageHeader
      title="Item Management"
      description="Add, edit and manage your shop's inventory."
      className={className}
      actions={
        <>
          {onRefresh && (
            <RefreshButton onClick={onRefresh} refreshing={refreshing} />
          )}
          {onBulkUpload && (
            <Btn variant="outline" icon={Upload} onClick={onBulkUpload}>
              Bulk Upload
            </Btn>
          )}
          <Link href="/items/menu" className={outlineLink}>
            <Utensils size={16} />
            Show Menu
          </Link>
          {onAddItem && (
            <Btn icon={Plus} onClick={onAddItem}>
              Add New Item
            </Btn>
          )}
        </>
      }
    />
  );
}
