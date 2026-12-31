"use client";

import { useMemo, useState, useEffect } from "react";
import { ArchiveRestore, Eye, Search, Trash2, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Btn } from "@/components/ui/Btn";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/States";
import { TableRowsSkeleton } from "@/components/ui/loading";
import { usePagePermissions } from "@/components/PermissionsProvider";
import { canEditPage, isPageManager } from "@/lib/page-access";
import { cn } from "@/lib/utils";
import { fmtDateTime, timeAgo } from "@/lib/format";
import type { TrashRecord } from "@/lib/trash";
import { getTrashRecords, purgeTrashRecord, restoreTrashRecord } from "./actions";

const PAGE = "Trash";

const STATUS_TONE: Record<string, string> = {
  deleted: "tint-orange",
  restored: "tint-green",
  permanently_deleted: "bg-surface3 text-muted",
};

async function fetchTrash(): Promise<TrashRecord[]> {
  return getTrashRecords();
}

export default function TrashPage() {
  const permissions = usePagePermissions();
  const canRestore = canEditPage(permissions, PAGE);
  const canPurge = isPageManager(permissions, PAGE);

  const [rows, setRows] = useState<TrashRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");
  const [detail, setDetail] = useState<TrashRecord | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<TrashRecord | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTrash()
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load Trash.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refresh() {
    setRows(await fetchTrash());
  }

  const modules = useMemo(
    () => [...new Set(rows.map((r) => r.module).filter(Boolean))].sort(),
    [rows]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (module && r.module !== module) return false;
      if (!q) return true;
      return [r.record_name, r.record_type, r.deleted_by_name, r.deletion_reason]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, module, search]);

  const doRestore = async (r: TrashRecord) => {
    try {
      await restoreTrashRecord(r.id);
      setDetail(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not restore the record.");
    }
  };

  const doPurge = async () => {
    if (!confirmPurge) return;
    try {
      await purgeTrashRecord(confirmPurge.id);
      setConfirmPurge(null);
      setDetail(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the record.");
      setConfirmPurge(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Trash"
        description="Deleted records from your restaurant. Restore or remove them permanently."
        actions={
          <span className="inline-flex items-center rounded-full bg-surface3 px-2.5 py-1 text-[11.5px] font-semibold text-muted">
            {rows.filter((r) => r.status === "deleted").length} in trash
          </span>
        }
      />

      {error && (
        <div className="notice mb-4 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">{error}</div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-72">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search deleted records…"
            className="neo-field h-10 w-full rounded-full border border-line bg-field pr-3.5 pl-9 text-sm text-ink outline-none transition-all placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
        </div>
        <select
          value={module}
          onChange={(e) => setModule(e.target.value)}
          className="neo-field h-10 rounded-full border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
        >
          <option value="">All modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.6fr_1fr_1fr_0.9fr_0.9fr_1fr] gap-3 border-b border-line bg-surface3 px-5 py-3 text-[11px] font-semibold tracking-wider text-muted uppercase sm:grid">
          <span>Record</span>
          <span>Module</span>
          <span>Deleted by</span>
          <span>Status</span>
          <span>Deleted</span>
          <span />
        </div>

        {loading ? (
          <TableRowsSkeleton rows={5} cols={5} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={ArchiveRestore}
            title="Trash is empty"
            description="Records you delete from your restaurant will appear here."
          />
        ) : (
          <ul>
            {visible.map((r) => (
              <li key={r.id}>
                <div className="grid grid-cols-1 gap-2 border-b border-line px-5 py-3.5 last:border-b-0 sm:grid-cols-[1.6fr_1fr_1fr_0.9fr_0.9fr_1fr] sm:items-center">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-ink">{r.record_name}</div>
                    <div className="text-[11.5px] text-muted">{r.record_type}</div>
                  </div>
                  <span className="justify-self-start rounded-full bg-surface3 px-2.5 py-0.5 text-[11.5px] font-medium text-muted">
                    {r.module || "—"}
                  </span>
                  <span className="truncate text-[12.5px] text-ink2">{r.deleted_by_name || "—"}</span>
                  <span
                    className={cn(
                      "justify-self-start rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold",
                      STATUS_TONE[r.status] ?? "bg-surface3 text-muted"
                    )}
                  >
                    {r.status.replace(/_/g, " ")}
                  </span>
                  <span className="text-[12px] text-muted" title={fmtDateTime(r.deleted_at)}>
                    {timeAgo(r.deleted_at)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setDetail(r)}
                      className="neo-control flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink2 transition-colors hover:bg-surface3 hover:text-ink"
                      aria-label="View record"
                    >
                      <Eye size={15} />
                    </button>
                    {canRestore && r.status === "deleted" && (
                      <Btn variant="soft" size="sm" icon={Undo2} onClick={() => doRestore(r)}>
                        Restore
                      </Btn>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Trash record"
        description={detail?.record_name}
        size="lg"
      >
        {detail && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-line">
              {[
                ["Type", detail.record_type],
                ["Module", detail.module || "—"],
                ["Deleted by", detail.deleted_by_name || "—"],
                ["Deleted at", fmtDateTime(detail.deleted_at)],
                ["Reason", detail.deletion_reason || "—"],
                ["Status", detail.status.replace(/_/g, " ")],
              ].map(([k, v], i) => (
                <div
                  key={k}
                  className={cn("flex justify-between gap-3 px-4 py-2.5", i > 0 && "border-t border-line")}
                >
                  <span className="text-[13px] font-medium text-muted">{k}</span>
                  <span className="text-right text-[13px] font-semibold text-ink">{v}</span>
                </div>
              ))}
            </div>

            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-ink2">Snapshot</div>
              <pre className="max-h-60 overflow-auto rounded-2xl bg-surface3 p-4 text-[12px] text-ink2">
                {JSON.stringify(detail.snapshot?.row ?? {}, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              {canRestore && detail.status === "deleted" && (
                <Btn icon={ArchiveRestore} onClick={() => doRestore(detail)}>
                  Restore
                </Btn>
              )}
              {canPurge && detail.status !== "permanently_deleted" && (
                <Btn variant="danger" icon={Trash2} onClick={() => setConfirmPurge(detail)}>
                  Delete permanently
                </Btn>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={confirmPurge !== null}
        onClose={() => setConfirmPurge(null)}
        title="Delete permanently"
        description={confirmPurge?.record_name}
      >
        <p className="text-[13.5px] text-ink2">
          This discards the snapshot for good and cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn variant="soft" onClick={() => setConfirmPurge(null)}>
            Cancel
          </Btn>
          <Btn variant="danger" icon={Trash2} onClick={doPurge}>
            Delete permanently
          </Btn>
        </div>
      </Modal>
    </div>
  );
}
