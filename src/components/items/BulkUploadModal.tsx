"use client";

import { X, Upload } from "lucide-react";

export default function BulkUploadModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative bg-white rounded-2xl shadow-pop w-full max-w-md animate-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border-light">
          <h2 className="text-base font-semibold text-text-primary">
            Bulk Upload Items
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors"
          >
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        <div className="px-6 py-8">
          <div className="flex flex-col items-center gap-4">
            <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-border flex items-center justify-center bg-surface-hover">
              <Upload className="w-8 h-8 text-text-muted" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-text-primary">
                Upload CSV or Excel file
              </p>
              <p className="text-xs text-text-muted mt-1">
                Supports .csv, .xlsx up to 5MB
              </p>
            </div>
            <button className="px-4 py-2 text-xs font-semibold text-white bg-primary rounded-lg hover:bg-primary-dark transition-colors shadow-sm shadow-primary/20">
              Choose File
            </button>
          </div>
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-border-light">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-text-secondary border border-border rounded-lg hover:bg-surface-hover transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
