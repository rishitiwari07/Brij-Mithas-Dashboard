"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  ScrollText,
  Search,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Btn } from "@/components/ui/Btn";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/States";
import { TableRowsSkeleton } from "@/components/ui/loading";
import { cn } from "@/lib/utils";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { type AuditLogEntry, getAuditLogs, getAuditModules } from "./actions";

const PAGE_SIZE = 15;

const selectClass =
  "neo-field h-10 rounded-full border border-line bg-field px-3 text-sm text-ink outline-none transition-all focus:border-brand focus:ring-4 focus:ring-brand/10";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [modules, setModules] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");
  const [status, setStatus] = useState<"all" | "success" | "failure">("all");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<AuditLogEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [rows, mods] = await Promise.all([
        getAuditLogs({ module: module || undefined, status, search: search || undefined }),
        getAuditModules(),
      ]);
      setLogs(rows);
      setModules(mods);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [module, status, search]);

  useEffect(() => {
    const t = setTimeout(() => void load(), search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const failures = useMemo(() => logs.filter((l) => l.status === "failure").length, [logs]);
  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const pageRows = logs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Every action recorded for your restaurant — newest first."
        actions={
          <>
            <span className="inline-flex items-center rounded-full tint-blue px-2.5 py-1 text-[11.5px] font-semibold">
              {logs.length} events
            </span>
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                failures ? "tint-red" : "bg-surface3 text-muted"
              )}
            >
              {failures} failures
            </span>
          </>
        }
      />

      {failures > 0 && (
        <div className="notice mb-4 flex items-center gap-3 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          <AlertTriangle size={16} className="shrink-0 text-danger" />
          {failures} failed action{failures > 1 ? "s" : ""} detected in the current window.
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-72">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search actions, users…"
            className="neo-field h-10 w-full rounded-full border border-line bg-field pr-3.5 pl-9 text-sm text-ink outline-none transition-all placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
        </div>
        <select
          value={module}
          onChange={(e) => {
            setModule(e.target.value);
            setPage(1);
          }}
          className={selectClass}
        >
          <option value="">All modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as "all" | "success" | "failure");
            setPage(1);
          }}
          className={selectClass}
        >
          <option value="all">All statuses</option>
          <option value="success">Success</option>
          <option value="failure">Failure</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.8fr_1fr_1fr_0.8fr_1fr_44px] gap-3 border-b border-line bg-surface3 px-5 py-3 text-[11px] font-semibold tracking-wider text-muted uppercase sm:grid">
          <span>Action</span>
          <span>User</span>
          <span>Module</span>
          <span>Status</span>
          <span>Time</span>
          <span />
        </div>

        {loading ? (
          <TableRowsSkeleton rows={6} cols={6} />
        ) : error ? (
          <EmptyState icon={ScrollText} title="Could not load audit logs" description={error} />
        ) : pageRows.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No audit events"
            description="Actions taken in your dashboard will appear here."
          />
        ) : (
          <ul>
            {pageRows.map((l) => (
              <li key={l.id}>
                <div className="grid grid-cols-1 gap-2 border-b border-line px-5 py-3.5 last:border-b-0 sm:grid-cols-[1.8fr_1fr_1fr_0.8fr_1fr_44px] sm:items-center">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                        l.status === "failure" ? "tint-red" : "tint-blue"
                      )}
                    >
                      <ScrollText size={13} />
                    </span>
                    <span className="truncate text-[13px] font-semibold text-ink">{l.action}</span>
                  </div>
                  <span className="truncate text-[12.5px] font-semibold text-ink2">{l.actor}</span>
                  <span className="justify-self-start rounded-full bg-surface3 px-2.5 py-0.5 text-[11.5px] font-medium text-muted">
                    {l.module || "—"}
                  </span>
                  <span
                    className={cn(
                      "justify-self-start rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold",
                      l.status === "failure" ? "tint-red" : "tint-green"
                    )}
                  >
                    {l.status}
                  </span>
                  <span className="text-[12px] text-muted" title={fmtDateTime(l.created_at)}>
                    {timeAgo(l.created_at)}
                  </span>
                  <button
                    onClick={() => setDetail(l)}
                    className="neo-control flex h-8 w-8 items-center justify-center justify-self-start rounded-full border border-line text-ink2 transition-colors hover:bg-surface3 hover:text-ink"
                    aria-label="View event"
                  >
                    <Eye size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {logs.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3">
            <span className="text-[12.5px] text-muted">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Btn
                variant="soft"
                size="sm"
                icon={ChevronLeft}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Btn>
              <Btn
                variant="soft"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight size={14} />
              </Btn>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Audit event"
        description={detail?.id.toUpperCase()}
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-surface2/70 p-4">
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                  detail.status === "failure" ? "tint-red" : "tint-blue"
                )}
              >
                <ShieldCheck size={20} />
              </span>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-ink">{detail.action}</div>
                <div className="text-[12.5px] text-muted">{fmtDateTime(detail.created_at)}</div>
              </div>
              <span
                className={cn(
                  "ml-auto rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                  detail.status === "failure" ? "tint-red" : "tint-green"
                )}
              >
                {detail.status}
              </span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-line">
              {[
                ["User", detail.actor],
                ["Module", detail.module || "—"],
                ["Status", detail.status],
                ["Event id", detail.id.toUpperCase()],
              ].map(([k, v], i) => (
                <div
                  key={k}
                  className={cn(
                    "flex justify-between gap-3 px-4 py-3",
                    i > 0 && "border-t border-line"
                  )}
                >
                  <span className="text-[13px] font-medium text-muted">{k}</span>
                  <span className="text-right text-[13.5px] font-semibold text-ink">{v}</span>
                </div>
              ))}
            </div>

            {Object.keys(detail.metadata).length > 0 && (
              <div>
                <div className="mb-1.5 text-[12px] font-semibold text-ink2">Details</div>
                <pre className="max-h-64 overflow-auto rounded-2xl bg-surface3 p-4 text-[12px] text-ink2">
                  {JSON.stringify(detail.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
