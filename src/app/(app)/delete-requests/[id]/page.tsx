"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, AlertCircle, RefreshCw, X, Trash2, ShieldX } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePageAccess } from "@/components/PermissionsProvider";
import { PageSkeleton } from "@/components/ui/loading";
import {
  approveDeletionRequest,
  getDeletionRequest,
  rejectDeletionRequest,
  retryDeletionRequest,
} from "../actions";
import { requestId, STATUS_LABELS, type DeletionRequest } from "../shared";

const STATUS_BADGES: Record<string, { label: string; bg: string; text: string }> = {
  pending: { label: STATUS_LABELS.pending, bg: "bg-warning-light", text: "text-warning" },
  approved: { label: STATUS_LABELS.approved, bg: "bg-success-light", text: "text-success" },
  rejected: { label: STATUS_LABELS.rejected, bg: "bg-danger-light", text: "text-danger" },
  completed: { label: STATUS_LABELS.completed, bg: "bg-info-light", text: "text-info" },
  failed: { label: STATUS_LABELS.failed, bg: "bg-danger-light", text: "text-danger" },
};

function formatWhen(ts: string | null | undefined): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function StatusBadge({ status }: { status: string }) {
  const badge = STATUS_BADGES[status] || STATUS_BADGES.pending;
  return (
    <span
      className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold ${badge.bg} ${badge.text}`}
    >
      {badge.label}
    </span>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 border-b border-divider last:border-0">
      <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
        {label}
      </span>
      <span className="text-[13px] text-text-primary break-words">{value || "—"}</span>
    </div>
  );
}

type DialogAction = "approve" | "reject";

function ActionDialog(props: {
  action: DialogAction | null;
  request: DeletionRequest | null;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (notes: string) => void;
}) {
  const { action, request } = props;
  if (!action || !request) return null;
  return (
    <ActionDialogBody
      key={`${action}-${request.id}`}
      {...props}
      action={action}
      request={request}
    />
  );
}

function ActionDialogBody({
  action,
  request,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  action: DialogAction;
  request: DeletionRequest;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (notes: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const isApprove = action === "approve";

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
      <div className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[470px] max-h-[90vh] flex flex-col animate-in overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider">
          <h3 className="text-[16px] font-bold text-text-primary">
            {isApprove ? "Approve deletion request?" : "Reject deletion request?"}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="p-2 rounded-lg hover:bg-surface-hover disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="p-3 bg-surface-hover rounded-xl">
            <p className="text-[13px] font-semibold text-text-primary font-mono">
              #{requestId(request.id)}
            </p>
            <p className="text-[12px] text-text-secondary break-all">
              {request.email || request.user_id}
            </p>
          </div>
          <p className="text-[13px] text-text-secondary">
            {isApprove
              ? "This permanently deletes the user account and their app data (support tickets, avatar files). It cannot be undone."
              : "The request is marked rejected. The account is not deleted."}
          </p>
          <div>
            <label
              htmlFor="deletion-detail-notes"
              className="block text-[12px] font-semibold text-text-secondary mb-1.5"
            >
              Admin notes (optional)
            </label>
            <textarea
              id="deletion-detail-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              disabled={busy}
              placeholder="Optional notes"
              className="w-full px-3.5 py-2 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all resize-none disabled:opacity-60"
            />
          </div>
          {error && <p className="text-[11px] text-primary">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-divider flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:border-primary/40 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(notes)}
            disabled={busy}
            className={`px-5 py-2 text-[13px] font-bold text-white rounded-xl transition-all disabled:opacity-50 ${
              isApprove
                ? "bg-brand hover:shadow-lg hover:shadow-primary/25"
                : "bg-danger hover:bg-danger"
            }`}
          >
            {busy
              ? isApprove
                ? "Approving…"
                : "Rejecting…"
              : isApprove
                ? "Approve & delete"
                : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DeleteRequestDetailContent() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { canEdit } = usePageAccess();

  const [request, setRequest] = useState<DeletionRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusBusy, setStatusBusy] = useState(false);
  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const row = await getDeletionRequest(id);
      if (!row) {
        setRequest(null);
        setError("This deletion request no longer exists.");
      } else {
        setRequest(row);
        setError("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load request.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const row = await getDeletionRequest(id);
        if (cancelled) return;
        if (!row) {
          setRequest(null);
          setError("This deletion request no longer exists.");
        } else {
          setRequest(row);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load request.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function confirmDialog(notes: string) {
    if (!request || dialogBusy) return;
    setDialogBusy(true);
    setDialogError("");
    try {
      if (dialog === "approve") {
        const result = await approveDeletionRequest(request.id, notes);
        if (!result.deleted) {
          setDialogError(result.message || "Approved, but wipe failed. Use Retry.");
          setRequest(result.request);
        } else {
          setDialog(null);
          setRequest(result.request);
          setSuccessMsg("Account deleted.");
          setTimeout(() => setSuccessMsg(""), 4000);
        }
      } else if (dialog === "reject") {
        const row = await rejectDeletionRequest(request.id, notes);
        setDialog(null);
        setRequest(row);
        setSuccessMsg("Request rejected.");
        setTimeout(() => setSuccessMsg(""), 4000);
      }
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setDialogBusy(false);
    }
  }

  async function handleRetry() {
    if (!request || statusBusy) return;
    setStatusBusy(true);
    setError("");
    try {
      const result = await retryDeletionRequest(request.id);
      setRequest(result.request);
      if (!result.deleted) {
        setError(result.message || "Deletion failed. Try again.");
      } else {
        setSuccessMsg("Account deleted.");
        setTimeout(() => setSuccessMsg(""), 4000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Retry failed.");
    } finally {
      setStatusBusy(false);
    }
  }

  if (loading) {
    return <PageSkeleton variant="detail" />;
  }

  if (!request) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-14 h-14 rounded-full bg-surface3 flex items-center justify-center mb-4">
          <AlertCircle className="w-6 h-6 text-text-muted" />
        </div>
        <p className="text-[14px] font-semibold text-text-primary mb-3">
          {error || "Request not found"}
        </p>
        <Link
          href="/delete-requests"
          className="text-[13px] font-semibold text-primary hover:underline"
        >
          Back to Delete Requests
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <Link
            href="/delete-requests"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-text-secondary bg-white border border-line rounded-xl hover:border-primary/40 hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight font-mono">
            #{requestId(request.id)}
          </h1>
          <StatusBadge status={request.status} />
          <button
            type="button"
            onClick={() => void load()}
            disabled={statusBusy}
            className="ml-auto p-2.5 text-text-secondary bg-white border border-line rounded-xl hover:bg-surface-hover hover:text-text-primary transition-colors disabled:opacity-50"
            aria-label="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {(error || successMsg) && (
          <div
            className={`notice flex items-center gap-2 px-4 py-3 rounded-xl text-[13px] ${
              error
                ? "bg-danger-light border border-danger/30 text-danger"
                : "bg-success-light border border-success/30 text-success"
            }`}
          >
            {error && <AlertCircle className="w-4 h-4 shrink-0" />}
            <span className="flex-1">{error || successMsg}</span>
            {error && (
              <button
                type="button"
                onClick={() => setError("")}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {canEdit &&
          (request.status === "pending" ||
            request.status === "approved" ||
            request.status === "failed") && (
          <div className="flex flex-wrap items-center gap-2">
            {request.status === "pending" && (
              <>
                <button
                  type="button"
                  disabled={statusBusy || dialogBusy}
                  onClick={() => {
                    setDialogError("");
                    setDialog("approve");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-brand rounded-xl hover:shadow-lg hover:shadow-primary/25 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  Approve & delete
                </button>
                <button
                  type="button"
                  disabled={statusBusy || dialogBusy}
                  onClick={() => {
                    setDialogError("");
                    setDialog("reject");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:border-primary/40 transition-colors disabled:opacity-50"
                >
                  <ShieldX className="w-4 h-4" />
                  Reject
                </button>
              </>
            )}
            {(request.status === "approved" || request.status === "failed") && (
              <button
                type="button"
                disabled={statusBusy}
                onClick={() => void handleRetry()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-warning rounded-xl hover:bg-warning transition-colors disabled:opacity-50"
              >
                {statusBusy ? "Working…" : "Retry deletion"}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-line p-5">
          <h2 className="text-[13px] font-bold text-text-primary mb-2">Request</h2>
          <InfoRow label="Request ID" value={<span className="font-mono">#{requestId(request.id)}</span>} />
          <InfoRow label="User ID" value={<span className="font-mono text-[12px]">{request.user_id}</span>} />
          <InfoRow label="Email" value={request.email} />
          <InfoRow label="Contact" value={request.contact} />
          <InfoRow label="Reason" value={request.reason} />
          <InfoRow label="Status" value={<StatusBadge status={request.status} />} />
          <InfoRow label="Created" value={formatWhen(request.created_at)} />
          <InfoRow label="Updated" value={formatWhen(request.updated_at)} />
        </div>

        <div className="bg-white rounded-2xl border border-line p-5">
          <h2 className="text-[13px] font-bold text-text-primary mb-2">Processing</h2>
          <InfoRow label="Processed at" value={formatWhen(request.processed_at)} />
          <InfoRow
            label="Processed by"
            value={
              request.processed_by ? (
                <span className="font-mono text-[12px]">{request.processed_by}</span>
              ) : (
                "—"
              )
            }
          />
          <InfoRow label="Admin notes" value={request.admin_notes || "—"} />
          {request.last_error && (
            <div className="mt-3 p-3 bg-danger-light border border-danger/30 rounded-xl">
              <p className="text-[11px] font-semibold text-danger uppercase tracking-wider mb-1">
                Last wipe error
              </p>
              <p className="text-[12px] text-danger break-words">
                {request.last_error}
              </p>
            </div>
          )}
          <p className="text-[12px] text-text-muted mt-3 leading-relaxed">
            Approving runs the server-side wipe: support tickets, avatar files, then the auth user.
            The request only becomes Completed after the auth user is verified gone.
          </p>
        </div>
      </div>

      <ActionDialog
        action={dialog}
        request={request}
        busy={dialogBusy}
        error={dialogError}
        onCancel={() => {
          if (!dialogBusy) {
            setDialog(null);
            setDialogError("");
          }
        }}
        onConfirm={(notes) => void confirmDialog(notes)}
      />
    </>
  );
}

export default function DeleteRequestDetailPage() {
  return (
    <DashboardLayout fullWidth>
      <DeleteRequestDetailContent />
    </DashboardLayout>
  );
}
