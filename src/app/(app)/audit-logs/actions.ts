"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * Restaurant Dashboard Audit Logs — read-only, tenant-scoped.
 *
 * The query runs on the caller's session client, so RLS
 * (`audit_logs_select_restaurant`) limits rows to the caller's own
 * `restaurant_id`. Platform/global audit events and every other restaurant's
 * events are invisible here — not filtered in the UI, filtered in the database.
 *
 * Retention is a platform concern and is intentionally not editable here.
 */

export type AuditStatus = "success" | "failure";

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  module: string;
  status: AuditStatus;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditFilters {
  module?: string;
  status?: AuditStatus | "all";
  search?: string;
}

function flatten(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: row.id as string,
    actor: (row.actor as string) || "System",
    action: (row.action as string) || "",
    module: (row.module as string) || "",
    status: ((row.status as string) || "success") as AuditStatus,
    metadata: (row.metadata as Record<string, unknown>) || {},
    created_at: row.created_at as string,
  };
}

export async function getAuditLogs(filters?: AuditFilters): Promise<AuditLogEntry[]> {
  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, actor, action, module, status, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (filters?.module) query = query.eq("module", filters.module);
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let rows = ((data as Record<string, unknown>[]) || []).map(flatten);
  const q = (filters?.search || "").trim().toLowerCase();
  if (q) {
    rows = rows.filter((l) =>
      [l.action, l.actor, l.module].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
    );
  }
  return rows;
}

/** Distinct modules present in the caller's own event window (for the filter). */
export async function getAuditModules(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("audit_logs").select("module").limit(1000);
  if (error) return [];
  const set = new Set<string>();
  for (const row of (data as { module: string }[]) || []) {
    if (row.module) set.add(row.module);
  }
  return [...set].sort();
}
