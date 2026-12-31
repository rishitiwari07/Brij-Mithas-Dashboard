"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import {
  requestId,
  RETRYABLE_STATUSES,
  type DeletionFilters,
  type DeletionRequest,
  type DeletionStatus,
} from "./shared";

function flatten(
  row: Record<string, unknown>,
  emails: Map<string, string>
): DeletionRequest {
  const userId = row.user_id as string;
  return {
    id: row.id as string,
    user_id: userId,
    status: (row.status as DeletionStatus) || "pending",
    reason: (row.reason as string) ?? null,
    contact: (row.contact as string) ?? null,
    admin_notes: (row.admin_notes as string) ?? null,
    last_error: (row.last_error as string) ?? null,
    processed_by: (row.processed_by as string) ?? null,
    processed_at: (row.processed_at as string) ?? null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    email: emails.get(userId) ?? null,
  };
}

async function emailsFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data, error } = await supabase.rpc("auth_emails_for", {
    p_ids: unique,
  });
  if (error) throw new Error(error.message);
  const map = new Map<string, string>();
  for (const row of (data as { user_id: string; email: string | null }[]) || []) {
    if (row.email) map.set(row.user_id, row.email);
  }
  return map;
}

export async function getDeletionRequests(
  filters?: DeletionFilters
): Promise<DeletionRequest[]> {
  const supabase = await createClient();
  let query = supabase
    .from("data_deletion_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters?.dateFrom) {
    query = query.gte("created_at", filters.dateFrom);
  }
  if (filters?.dateTo) {
    query = query.lte("created_at", filters.dateTo);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const raw = (data as Record<string, unknown>[]) || [];
  const emails = await emailsFor(
    supabase,
    raw.map((r) => r.user_id as string)
  );
  const rows = raw.map((r) => flatten(r, emails));

  const q = (filters?.search || "").trim().toLowerCase();
  if (q) {
    return rows.filter((r) =>
      [r.id, requestId(r.id), r.user_id, r.email, r.reason, r.contact, r.admin_notes, r.last_error]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }
  return rows;
}

export async function getDeletionRequest(
  id: string
): Promise<DeletionRequest | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("data_deletion_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const emails = await emailsFor(supabase, [data.user_id as string]);
  return flatten(data as Record<string, unknown>, emails);
}

export async function rejectDeletionRequest(
  id: string,
  adminNotes?: string
): Promise<DeletionRequest> {
  await requirePageEdit("Delete Requests");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in again and retry.");

  const { data: current, error: readErr } = await supabase
    .from("data_deletion_requests")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!current) throw new Error("Request not found.");
  if (current.status !== "pending") {
    throw new Error(
      `Only pending requests can be rejected (this one is ${current.status}).`
    );
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("data_deletion_requests")
    .update({
      status: "rejected",
      admin_notes: adminNotes?.trim() || null,
      last_error: null,
      processed_by: user.id,
      processed_at: now,
      updated_at: now,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  const emails = await emailsFor(supabase, [data.user_id as string]);
  return flatten(data as Record<string, unknown>, emails);
}

export type ApproveResult = {
  request: DeletionRequest;
  /** true only when the server wipe finished and status is `completed`. */
  deleted: boolean;
  message?: string;
};

export async function approveDeletionRequest(
  id: string,
  adminNotes?: string
): Promise<ApproveResult> {
  await requirePageEdit("Delete Requests");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in again and retry.");

  const { data: current, error: readErr } = await supabase
    .from("data_deletion_requests")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!current) throw new Error("Request not found.");
  if (
    current.status === "rejected" ||
    current.status === "completed" ||
    current.status === "approved" ||
    current.status === "failed"
  ) {
    throw new Error(
      current.status === "pending"
        ? "Request not found in pending state."
        : `Cannot approve a ${current.status} request — use Retry if needed.`
    );
  }

  // Claim: pending → approved only once (blocks double-click / double approve).
  const now = new Date().toISOString();
  const { data: claimed, error: claimErr } = await supabase
    .from("data_deletion_requests")
    .update({
      status: "approved",
      admin_notes: adminNotes?.trim() || null,
      last_error: null,
      // processed_by / processed_at are set only after a successful wipe.
      updated_at: now,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (claimErr) throw new Error(claimErr.message);
  if (!claimed) {
    // Someone else already claimed — fall through to runDeletion only if approved.
    const recheck = await supabase
      .from("data_deletion_requests")
      .select("status")
      .eq("id", id)
      .maybeSingle();
    const st = recheck.data?.status;
    if (st !== "approved" && st !== "failed") {
      throw new Error(
        `Request is ${st ?? "missing"} — only pending can be approved.`
      );
    }
  }

  return runDeletion(supabase, id, user.id);
}

/** Re-run the wipe for an approved/failed request. */
export async function retryDeletionRequest(
  id: string
): Promise<ApproveResult> {
  await requirePageEdit("Delete Requests");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in again and retry.");

  const { data: current } = await supabase
    .from("data_deletion_requests")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (!current) throw new Error("Request not found.");
  if (!RETRYABLE_STATUSES.includes(current.status as DeletionStatus)) {
    throw new Error("Only approved or failed requests can be retried.");
  }
  return runDeletion(supabase, id, user.id);
}

async function runDeletion(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  adminId: string
): Promise<ApproveResult> {
  const { data: fnData, error: fnErr } = await supabase.functions.invoke(
    "delete-user-account",
    { body: { request_id: id } }
  );

  const request = await getDeletionRequest(id);
  if (!request) throw new Error("Request not found.");

  // Surface the edge function's error body when present.
  const edgeMessage =
    (fnData as { error?: string } | null)?.error ||
    fnErr?.message ||
    null;

  if (fnErr || edgeMessage) {
    const message =
      edgeMessage ||
      "Account wipe failed. The request stays Approved/Failed — use Retry.";
    // Edge already marks `failed` on most errors; cover unreachable/function-down.
    if (request.status === "approved") {
      const now = new Date().toISOString();
      await supabase
        .from("data_deletion_requests")
        .update({
          status: "failed",
          last_error: message,
          processed_by: adminId,
          updated_at: now,
        })
        .eq("id", id)
        .eq("status", "approved");
      const refreshed = await getDeletionRequest(id);
      return {
        request: refreshed ?? request,
        deleted: false,
        message,
      };
    }
    return { request, deleted: false, message };
  }

  if (request.status !== "completed") {
    const message = "Account wipe did not finish. Use Retry.";
    return { request, deleted: false, message };
  }

  return { request, deleted: true };
}
