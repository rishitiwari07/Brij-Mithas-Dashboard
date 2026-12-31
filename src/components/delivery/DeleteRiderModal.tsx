"use client";

import { useState, useEffect } from "react";
import { X, AlertTriangle, Trash2 } from "lucide-react";
import { deleteRider } from "@/app/(app)/delivery/actions";
import type { Rider } from "./types";

/**
 * Confirmation for the permanent rider delete. The message the server refuses
 * with (active work / unsettled cash) is shown verbatim so the manager knows
 * why nothing happened — the button stays live to retry.
 */
export default function DeleteRiderModal({
  rider,
  onClose,
  onDeleted,
}: {
  rider: Rider | null;
  onClose: () => void;
  onDeleted: (rider: Rider) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = Boolean(rider);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = ""; };
    }
  }, [open]);

  if (!rider) return null;
  const target = rider;

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    const result = await deleteRider(target.id);
    if (result.ok) {
      onDeleted(target);
      return;
    }
    setError(result.message);
    setDeleting(false);
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={deleting ? undefined : onClose} />
      <div className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[430px] animate-in overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider">
          <h2 className="text-[16px] font-bold text-text-primary">Delete Rider?</h2>
          <button onClick={onClose} disabled={deleting} className="p-2 rounded-lg hover:bg-surface-hover transition-colors disabled:opacity-50">
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="flex items-center gap-3 p-3 bg-surface-hover rounded-xl">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-500 to-pink-500 flex items-center justify-center text-white text-[12px] font-bold shrink-0">
              {rider.name.split(" ").map((n) => n[0]).join("")}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-text-primary truncate">{rider.name}</p>
              <p className="text-[12px] text-text-muted">{rider.mobile}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 bg-danger-light rounded-xl">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
            <p className="text-[12px] leading-relaxed text-text-secondary">
              This will permanently remove this rider and their rider account/data. This action cannot be undone.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3 bg-danger-light border border-danger/30 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <p className="text-[12px] leading-relaxed text-danger">{error}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-divider flex items-center justify-end gap-3">
          <button onClick={onClose} disabled={deleting} className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors disabled:opacity-50">Cancel</button>
          <button onClick={handleDelete} disabled={deleting} className="inline-flex items-center gap-2 px-5 py-2 text-[13px] font-bold text-white bg-danger rounded-xl hover:bg-danger/90 transition-colors disabled:opacity-70">
            {deleting ? (
              <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            {deleting ? "Deleting..." : "Delete Rider"}
          </button>
        </div>
      </div>
    </div>
  );
}
