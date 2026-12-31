"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  UserRoundX,
  Inbox,
  AlertCircle,
  X,
} from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { EmptyState } from "@/components/ui/States";
import { usePageAccess } from "@/components/PermissionsProvider";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  approveDeletionRequest,
  getDeletionRequests,
  rejectDeletionRequest,
  retryDeletionRequest,
} from "./actions";
import { requestId, STATUS_LABELS, type DeletionRequest } from "./shared";

type StatusFilter =
  | "all"
  | "pending"
  | "approved"
  | "rejected"
  | "completed"
  | "failed";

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

function SummaryTile({
  label,
  count,
  active,
  onClick,
  iconColor,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  iconColor: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-2xl px-4 py-3.5 border transition-all ${
        active
          ? "bg-primary/5 border-primary/40 shadow-sm"
          : "bg-white border-line hover:border-primary/30"
      }`}
    >
      <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">
        {label}
      </p>
      <p className={`text-2xl font-bold ${active ? "text-primary" : "text-text-primary"}`}>
        {count}
      </p>
      <span className={`mt-1 inline-block w-6 h-1 rounded-full ${iconColor}`} />
    </button>
  );
}

type DialogAction = "approve" | "reject";

function DialogBody({
  action,
  request,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  action: Exclude<DialogAction, null>;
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
          <div className="p-3 bg-surface-hover rounded-xl space-y-1">
            <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
              Request
            </p>
            <p className="text-[13px] font-semibold text-text-primary font-mono">
              #{requestId(request.id)}
            </p>
            <p className="text-[12px] text-text-secondary break-all">
              {request.email || request.user_id}
            </p>
            {request.reason && (
              <p className="text-[12px] text-text-secondary pt-1">
                Reason: {request.reason}
              </p>
            )}
          </div>

          <p className="text-[13px] text-text-secondary">
            {isApprove
              ? "This permanently deletes the user account and their app data (support tickets, avatar files). It cannot be undone."
              : "The request is marked rejected. The account is not deleted."}
          </p>

          <div>
            <label
              htmlFor="deletion-admin-notes"
              className="block text-[12px] font-semibold text-text-secondary mb-1.5"
            >
              Admin notes (optional)
            </label>
            <textarea
              id="deletion-admin-notes"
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

function DeleteRequestsContent() {
  const [rows, setRows] = useState<DeletionRequest[]>([]);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [counts, setCounts] = useState({
    all: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    completed: 0,
    failed: 0,
  });
  const [dialog, setDialog] = useState<{
    action: DialogAction;
    request: DeletionRequest;
  } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState("");
  const { canEdit } = usePageAccess();

  useEffect(() => {
    let cancelled = false;
    async function fetchRows() {
      setError("");
      try {
        const base = { search: search || undefined };
        const [filtered, all] = await Promise.all([
          getDeletionRequests({
            ...base,
            status: status !== "all" ? status : undefined,
          }),
          getDeletionRequests(base),
        ]);
        if (cancelled) return;
        setRows(filtered);
        setCounts({
          all: all.length,
          pending: all.filter((r) => r.status === "pending").length,
          approved: all.filter((r) => r.status === "approved").length,
          rejected: all.filter((r) => r.status === "rejected").length,
          completed: all.filter((r) => r.status === "completed").length,
          failed: all.filter((r) => r.status === "failed").length,
        });
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "Failed to load deletion requests."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchRows();
    return () => {
      cancelled = true;
    };
  }, [status, search]);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const base = { search: search || undefined };
      const [filtered, all] = await Promise.all([
        getDeletionRequests({
          ...base,
          status: status !== "all" ? status : undefined,
        }),
        getDeletionRequests(base),
      ]);
      setRows(filtered);
      setCounts({
        all: all.length,
        pending: all.filter((r) => r.status === "pending").length,
        approved: all.filter((r) => r.status === "approved").length,
        rejected: all.filter((r) => r.status === "rejected").length,
        completed: all.filter((r) => r.status === "completed").length,
        failed: all.filter((r) => r.status === "failed").length,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load deletion requests.");
    } finally {
      setRefreshing(false);
    }
  }, [status, search]);

  useEffect(() => {
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    (async () => {
      const supabase = createClient();
      const { data: rid } = await supabase.rpc("current_restaurant_id");
      if (cancelled || typeof rid !== "string" || !rid) return;
      channel = supabase
        .channel("deletion-requests-list")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "data_deletion_requests",
            filter: `restaurant_id=eq.${rid}`,
          },
          () => {
            void load();
          }
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) {
        const supabase = createClient();
        supabase.removeChannel(channel);
      }
    };
  }, [load]);

  async function confirmDialog(notes: string) {
    if (!dialog || dialogBusy) return;
    setDialogBusy(true);
    setDialogError("");
    const { action, request } = dialog;
    try {
      if (action === "approve") {
        const result = await approveDeletionRequest(request.id, notes);
        if (!result.deleted) {
          setDialogError(
            result.message ||
              "Approved, but account wipe failed. Use Retry on the row."
          );
        } else {
          setDialog(null);
          setSuccessMsg(`#${requestId(request.id)} approved and account deleted.`);
          setTimeout(() => setSuccessMsg(""), 4000);
          await load();
        }
      } else {
        await rejectDeletionRequest(request.id, notes);
        setDialog(null);
        setSuccessMsg(`#${requestId(request.id)} rejected.`);
        setTimeout(() => setSuccessMsg(""), 4000);
        await load();
      }
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setDialogBusy(false);
    }
  }

  async function handleRetry(row: DeletionRequest) {
    if (actionBusyId) return;
    setActionBusyId(row.id);
    setError("");
    try {
      const result = await retryDeletionRequest(row.id);
      if (!result.deleted) {
        setError(result.message || "Deletion failed. Try again.");
      } else {
        setSuccessMsg(`#${requestId(row.id)} account deleted.`);
        setTimeout(() => setSuccessMsg(""), 4000);
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Retry failed.");
    } finally {
      setActionBusyId(null);
    }
  }

  const tabs: { key: StatusFilter; label: string }[] = [
    { key: "all", label: `All (${counts.all})` },
    { key: "pending", label: `Pending (${counts.pending})` },
    { key: "approved", label: `Approved (${counts.approved})` },
    { key: "failed", label: `Failed (${counts.failed})` },
    { key: "rejected", label: `Rejected (${counts.rejected})` },
    { key: "completed", label: `Completed (${counts.completed})` },
  ];

  return (
    <>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <UserRoundX className="w-6 h-6 text-primary" />
              <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
                Delete Requests
              </h1>
            </div>
            <p className="text-sm text-text-secondary mt-1.5">
              Account deletion requests from the Brij Mithas app — approve to wipe data, or reject to keep the account.
            </p>
          </div>

          <button
            type="button"
            onClick={() => load()}
            disabled={refreshing}
            className="p-2.5 self-start text-text-secondary bg-white border border-line rounded-xl hover:bg-surface-hover hover:text-text-primary transition-colors disabled:opacity-50"
            aria-label="Refresh"
          >
            {refreshing ? (
              <span aria-hidden="true" className="block h-4 w-4 rounded-full skeleton sk-shimmer" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <SummaryTile
            label="All"
            count={counts.all}
            active={status === "all"}
            onClick={() => setStatus("all")}
            iconColor="bg-primary"
          />
          <SummaryTile
            label="Pending"
            count={counts.pending}
            active={status === "pending"}
            onClick={() => setStatus("pending")}
            iconColor="bg-warning"
          />
          <SummaryTile
            label="Approved"
            count={counts.approved}
            active={status === "approved"}
            onClick={() => setStatus("approved")}
            iconColor="bg-success"
          />
          <SummaryTile
            label="Failed"
            count={counts.failed}
            active={status === "failed"}
            onClick={() => setStatus("failed")}
            iconColor="bg-danger"
          />
          <SummaryTile
            label="Rejected"
            count={counts.rejected}
            active={status === "rejected"}
            onClick={() => setStatus("rejected")}
            iconColor="bg-danger"
          />
          <SummaryTile
            label="Completed"
            count={counts.completed}
            active={status === "completed"}
            onClick={() => setStatus("completed")}
            iconColor="bg-[#0ea5e9]"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-xs group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Email, user id, request id, reason..."
              className="w-full pl-9 pr-4 py-2.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all placeholder:text-text-muted"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatus(t.key)}
              className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full whitespace-nowrap transition-all duration-200 ${
                status === t.key
                  ? "bg-primary text-white shadow-sm"
                  : "text-text-secondary bg-white border border-line hover:border-primary/40 hover:text-text-primary"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {successMsg && (
        <div className="notice flex items-center gap-2 mb-4 px-4 py-3 bg-success-light border border-success/30 rounded-xl text-[13px] text-success">
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="notice flex items-center gap-2 mb-4 px-4 py-3 bg-danger-light border border-danger/30 rounded-xl text-[13px] text-danger">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => {
              setError("");
              void load();
            }}
            className="font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-line overflow-hidden">
          <div className="px-5 py-3 bg-surface3 border-b border-divider h-10" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="px-5 py-4 border-b border-divider animate-pulse">
              <div className="flex gap-4">
                <div className="h-4 w-20 bg-divider rounded" />
                <div className="h-4 flex-1 bg-divider rounded" />
                <div className="h-4 w-24 bg-divider rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line">
          <EmptyState
            icon={search || status !== "all" ? Search : Inbox}
            title={
              search || status !== "all"
                ? "No matching delete requests"
                : "No delete requests yet"
            }
            description={
              search || status !== "all"
                ? "Try changing your filters or search."
                : "Requests from Settings → Delete Account will show up here."
            }
          />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-line overflow-hidden">
          <div className="hidden lg:grid grid-cols-[0.7fr_1.4fr_1.2fr_0.8fr_0.9fr_1fr_auto] gap-3 px-5 py-3 bg-surface3 border-b border-divider text-[11px] font-semibold text-text-muted uppercase tracking-wider">
            <span>Request</span>
            <span>User</span>
            <span>Reason</span>
            <span>Status</span>
            <span>Created</span>
            <span>Processed</span>
            <span>Actions</span>
          </div>
          {rows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-1 lg:grid-cols-[0.7fr_1.4fr_1.2fr_0.8fr_0.9fr_1fr_auto] gap-1 lg:gap-3 px-5 py-4 border-b border-divider items-center hover:bg-surface3 transition-colors"
            >
              <Link
                href={`/delete-requests/${row.id}`}
                className="text-[13px] font-semibold text-primary font-mono hover:underline"
              >
                #{requestId(row.id)}
              </Link>
              <Link
                href={`/delete-requests/${row.id}`}
                className="text-[13px] font-semibold text-text-primary truncate hover:text-primary"
              >
                {row.email || "—"}
                <span className="block text-[11px] font-normal text-text-muted font-mono truncate">
                  {row.user_id}
                </span>
              </Link>
              <span className="text-[13px] text-text-primary truncate" title={row.reason || ""}>
                {row.reason || "—"}
              </span>
              <span>
                <StatusBadge status={row.status} />
                {row.status === "failed" && row.last_error && (
                  <span
                    className="block mt-1 text-[11px] text-danger truncate max-w-[220px]"
                    title={row.last_error}
                  >
                    {row.last_error}
                  </span>
                )}
              </span>
              <span className="text-[12px] text-text-muted">{formatWhen(row.created_at)}</span>
              <span className="text-[12px] text-text-muted">
                {row.processed_at ? formatWhen(row.processed_at) : "—"}
              </span>
              <span className="flex items-center gap-2 justify-end">
                {canEdit && row.status === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={dialogBusy || actionBusyId === row.id}
                      onClick={() => {
                        setDialogError("");
                        setDialog({ action: "approve", request: row });
                      }}
                      className="px-3 py-1.5 text-[11px] font-bold text-white bg-brand rounded-lg hover:shadow-md hover:shadow-primary/20 transition-all disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={dialogBusy || actionBusyId === row.id}
                      onClick={() => {
                        setDialogError("");
                        setDialog({ action: "reject", request: row });
                      }}
                      className="px-3 py-1.5 text-[11px] font-semibold text-text-primary bg-white border border-line rounded-lg hover:border-primary/40 transition-colors disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </>
                )}
                {canEdit && (row.status === "approved" || row.status === "failed") && (
                  <button
                    type="button"
                    disabled={actionBusyId === row.id}
                    onClick={() => void handleRetry(row)}
                    className="px-3 py-1.5 text-[11px] font-bold text-white bg-warning rounded-lg hover:bg-warning transition-colors disabled:opacity-50"
                  >
                    {actionBusyId === row.id ? "Working…" : "Retry"}
                  </button>
                )}
                <Link
                  href={`/delete-requests/${row.id}`}
                  className="px-3 py-1.5 text-[11px] font-semibold text-text-secondary bg-white border border-line rounded-lg hover:border-primary/40 hover:text-text-primary transition-colors"
                >
                  View
                </Link>
              </span>
            </div>
          ))}
        </div>
      )}

      {dialog && (
        <DialogBody
          key={`${dialog.action}-${dialog.request.id}`}
          action={dialog.action}
          request={dialog.request}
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
      )}
    </>
  );
}

export default function DeleteRequestsPage() {
  return (
    <DashboardLayout fullWidth>
      <DeleteRequestsContent />
    </DashboardLayout>
  );
}
