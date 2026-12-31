"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import { PAGE_SIZE, type Paged } from "@/lib/pagination";
import type { NewRiderPayload, NewSettlementPayload, Rider } from "@/components/delivery/types";

// Riders, Deliveries and Settlements are three separate pages with three
// separate levels, and they share this file — so every write names its page.
// Cash is Settlements work even when a control opens it from the Riders screen.

export async function getRiders(): Promise<Rider[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("riders")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  return (data || []) as Rider[];
}

export async function getAllRiders(): Promise<Rider[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("riders")
    .select("*")
    .order("created_at", { ascending: false });
  return (data || []) as Rider[];
}

export async function createRider(payload: NewRiderPayload): Promise<Rider> {
  await requirePageEdit("Riders");
  const supabase = await createClient();
  const colors = [
    "from-blue-500 to-indigo-500",
    "from-emerald-500 to-teal-500",
    "from-violet-500 to-purple-500",
    "from-amber-500 to-orange-500",
    "from-rose-500 to-pink-500",
    "from-cyan-500 to-sky-500",
  ];
  const avatarColor = colors[Math.floor(Math.random() * colors.length)];

  const { count } = await supabase
    .from("riders")
    .select("*", { count: "exact", head: true });
  const riderCode = `RDR-${String((count || 0) + 1).padStart(3, "0")}`;

  const { data, error } = await supabase
    .from("riders")
    .insert({
      rider_code: riderCode,
      name: payload.name,
      mobile: payload.mobile,
      email: payload.email || null,
      vehicle_type: payload.vehicle_type,
      vehicle_number: payload.vehicle_number || null,
      avatar_color: avatarColor,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as Rider;
}

export async function updateRider(id: string, payload: NewRiderPayload): Promise<Rider> {
  await requirePageEdit("Riders");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("riders")
    .update({
      name: payload.name,
      mobile: payload.mobile,
      email: payload.email || null,
      vehicle_type: payload.vehicle_type,
      vehicle_number: payload.vehicle_number || null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as Rider;
}

export async function updateRiderStatus(id: string, status: string): Promise<void> {
  await requirePageEdit("Riders");
  const supabase = await createClient();
  const { error } = await supabase
    .from("riders")
    .update({ status })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deactivateRider(id: string): Promise<void> {
  await requirePageEdit("Riders");
  const supabase = await createClient();
  const { error } = await supabase
    .from("riders")
    .update({ is_active: false })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export type DeleteRiderResult =
  | { ok: true }
  | { ok: false; code: "blocked" | "not_found" | "error"; message: string };

// `"use server"` files may only export async functions, so this stays private.
const RIDER_DELETE_BLOCKED =
  "This rider cannot be deleted while active deliveries or unsettled cash are pending.";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Permanent delete. Blocked while the rider still has work or cash, because the
 * row that tracks both disappears with them.
 *
 * Order matters: the login account is removed *before* the rider row — if that
 * step fails nothing below has run, so a rider can never be left behind with a
 * live auth account. Orders, customers and delivery history are never touched:
 * `deliveries.rider_id` is `ON DELETE SET NULL` and the cash tables cascade.
 */
export async function deleteRider(riderId: string): Promise<DeleteRiderResult> {
  if (!UUID_RE.test(riderId)) return { ok: false, code: "not_found", message: "Rider not found." };

  try {
    await requirePageEdit("Riders");
  } catch (error) {
    return { ok: false, code: "error", message: (error as Error).message };
  }

  const supabase = await createClient();
  const { data: rider, error: readErr } = await supabase
    .from("riders")
    .select("id")
    .eq("id", riderId)
    .maybeSingle();
  if (readErr) return { ok: false, code: "error", message: readErr.message };
  if (!rider) return { ok: false, code: "not_found", message: "Rider not found." };

  const [active, unsettled, delivered, collections, stats] = await Promise.all([
    supabase
      .from("deliveries")
      .select("id", { count: "exact", head: true })
      .eq("rider_id", riderId)
      .not("status", "in", "(delivered,cancelled)"),
    supabase
      .from("rider_settlements")
      .select("id", { count: "exact", head: true })
      .eq("rider_id", riderId)
      .neq("status", "verified"),
    supabase
      .from("deliveries")
      .select("id, cod_collected")
      .eq("rider_id", riderId)
      .eq("status", "delivered")
      .gt("cod_collected", 0),
    supabase.from("rider_collections").select("order_id").eq("rider_id", riderId),
    getRiderStats(riderId),
  ]);

  const guardFailure = [active, unsettled, delivered, collections].find((r) => r.error);
  if (guardFailure?.error) return { ok: false, code: "error", message: guardFailure.error.message };

  // Cash still in the rider's hand: recorded but unsettled, or delivered but
  // never handed over at all.
  const recorded = new Set((collections.data ?? []).map((c) => c.order_id));
  const unrecorded = (delivered.data ?? []).some((d) => !recorded.has(d.id));
  if ((active.count ?? 0) > 0 || (unsettled.count ?? 0) > 0 || unrecorded || stats.pendingCash > 0) {
    return { ok: false, code: "blocked", message: RIDER_DELETE_BLOCKED };
  }

  const { data: fnData, error: fnErr } = await supabase.functions.invoke("rider-delete", {
    body: { rider_id: riderId },
  });
  let edgeMessage = (fnData as { error?: string } | null)?.error || null;
  if (!edgeMessage && fnErr) {
    const context = (fnErr as { context?: Response }).context;
    if (context) {
      try {
        edgeMessage = ((await context.json()) as { error?: string }).error || null;
      } catch {
        /* fall through to the generic message */
      }
    }
    edgeMessage = edgeMessage || fnErr.message;
  }
  if (edgeMessage) {
    return {
      ok: false,
      code: "error",
      message: `Could not remove the rider's login account: ${edgeMessage}. Nothing was deleted.`,
    };
  }

  const { error: delErr } = await supabase.from("riders").delete().eq("id", riderId);
  if (delErr) {
    return { ok: false, code: "error", message: `Could not delete rider: ${delErr.message}. Try again.` };
  }

  return { ok: true };
}

/** Rows plus the exact count of the whole filtered dataset, in one RLS query. */
export async function getDeliveries(
  filters?: { status?: string; dateFrom?: string; dateTo?: string; search?: string; riderId?: string },
  limit: number = PAGE_SIZE,
  offset: number = 0
): Promise<Paged<Record<string, unknown>>> {
  const supabase = await createClient();
  let query = supabase
    .from("deliveries")
    .select("*", { count: "exact" })
    .order("assigned_at", { ascending: false });

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters?.riderId) {
    query = query.eq("rider_id", filters.riderId);
  }
  if (filters?.dateFrom) {
    query = query.gte("assigned_at", filters.dateFrom);
  }
  if (filters?.dateTo) {
    query = query.lte("assigned_at", filters.dateTo);
  }
  if (filters?.search) {
    query = query.or(`order_code.ilike.%${filters.search}%,customer_name.ilike.%${filters.search}%`);
  }

  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function updateDeliveryStatus(id: string, status: string): Promise<void> {
  await requirePageEdit("Deliveries");
  const supabase = await createClient();

  // Restaurant-first flow: only a pending delivery can become assigned, and
  // the transition is atomic (conditional update) so duplicate Accept clicks
  // can never dispatch twice.
  if (status === "assigned") {
    const update: Record<string, string | null> = {
      status,
      assigned_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from("deliveries")
      .update(update)
      .eq("id", id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      throw new Error(
        "This delivery is no longer pending. It may already be accepted.",
      );
    }
    await supabase.functions.invoke("rider-order-dispatch", {
      body: { delivery_id: id, action: "dispatch" },
    }).catch(() => {});
    return;
  }

  const update: Record<string, string | null> = { status };
  if (status === "accepted") update.accepted_at = new Date().toISOString();
  if (status === "picked_up") update.picked_up_at = new Date().toISOString();
  if (status === "out_for_delivery") update.out_for_delivery_at = new Date().toISOString();
  if (status === "arrived_at_drop") update.arrived_at_drop_at = new Date().toISOString();
  if (status === "delivered") update.delivered_at = new Date().toISOString();
  if (status === "cancelled") update.cancelled_at = new Date().toISOString();
  const { error } = await supabase
    .from("deliveries")
    .update(update)
    .eq("id", id);
  if (error) throw new Error(error.message);
  if (status === "cancelled") {
    await supabase.functions.invoke("rider-order-dispatch", {
      body: { delivery_id: id, action: "cancel_alert", reason: "cancelled" },
    }).catch(() => {});
  }
}

export async function getCollections(riderId?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("rider_collections")
    .select("*")
    .order("collected_at", { ascending: false });

  if (riderId) {
    query = query.eq("rider_id", riderId);
  }

  const { data } = await query;
  return data || [];
}

export async function createCollection(riderId: string, orderId: string, amount: number) {
  await requirePageEdit("Settlements");
  const supabase = await createClient();
  // The rider_ledger row is written by the `rider_collections` trigger, so a
  // collection can never exist without its ledger entry (or be written twice).
  const { error: collErr } = await supabase
    .from("rider_collections")
    .insert({ rider_id: riderId, order_id: orderId, amount });
  if (collErr) throw new Error(collErr.message);
}

export async function getSettlements(riderId?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("rider_settlements")
    .select("*")
    .order("submitted_at", { ascending: false });

  if (riderId) {
    query = query.eq("rider_id", riderId);
  }

  const { data } = await query;
  return data || [];
}

export async function createSettlement(payload: NewSettlementPayload) {
  await requirePageEdit("Settlements");
  const supabase = await createClient();
  // Direct settlement: the dashboard settle action is the verification — the
  // settlement is recorded as verified immediately.
  const { data: settlement, error: setErr } = await supabase
    .from("rider_settlements")
    .insert({
      rider_id: payload.rider_id,
      amount: payload.amount,
      payment_method: payload.payment_method,
      status: "verified",
      verified_at: new Date().toISOString(),
      reference: payload.reference || null,
      notes: payload.notes || null,
    })
    .select()
    .single();
  if (setErr) throw new Error(setErr.message);

  const { error: ledgerErr } = await supabase
    .from("rider_ledger")
    .insert({
      rider_id: payload.rider_id,
      type: "settlement",
      amount: -payload.amount,
      settlement_id: settlement.id,
    });
  if (ledgerErr) throw new Error(ledgerErr.message);

  return settlement;
}

export async function getLedger(riderId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("rider_ledger")
    .select("*, rider_settlements(payment_method, reference, notes, status)")
    .eq("rider_id", riderId)
    .order("created_at", { ascending: false });

  // Only show settlement entries for settlements that are actually verified,
  // so the drawer matches the verified-settled summary.
  const visible = (data || []).filter(
    (e) =>
      !e.settlement_id ||
      (e.rider_settlements &&
        Array.isArray(e.rider_settlements) &&
        e.rider_settlements[0]?.status === "verified") ||
      (e.rider_settlements && e.rider_settlements.status === "verified")
  );
  return visible;
}

export async function getRiderStats(riderId: string) {
  const supabase = await createClient();

  const { data: collections } = await supabase
    .from("rider_collections")
    .select("amount")
    .eq("rider_id", riderId);

  const { data: settlements } = await supabase
    .from("rider_settlements")
    .select("amount")
    .eq("rider_id", riderId)
    .eq("status", "verified");

  const { data: deliveries } = await supabase
    .from("deliveries")
    .select("id, delivered_at")
    .eq("rider_id", riderId);

  const totalCollected = (collections || []).reduce((s, c) => s + c.amount, 0);
  const totalSettled = (settlements || []).reduce((s, s2) => s + s2.amount, 0);
  const today = new Date().toISOString().split("T")[0];
  const todayDeliveries = (deliveries || []).filter(
    (d) => d.delivered_at && d.delivered_at.startsWith(today)
  ).length;

  return {
    totalCollected,
    totalSettled,
    pendingCash: totalCollected - totalSettled,
    todayDeliveries,
    totalDeliveries: (deliveries || []).length,
  };
}

export async function getSettlementSummary() {
  const supabase = await createClient();

  const { data: collections } = await supabase
    .from("rider_collections")
    .select("amount");

  const { data: settlements } = await supabase
    .from("rider_settlements")
    .select("amount")
    .eq("status", "verified");

  const totalCollected = (collections || []).reduce((s, c) => s + c.amount, 0);
  const totalSettled = (settlements || []).reduce((s, c) => s + c.amount, 0);

  return {
    totalCollected,
    totalSettled,
    pendingCash: totalCollected - totalSettled,
  };
}
