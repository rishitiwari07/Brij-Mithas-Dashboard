import { createClient } from "@/lib/supabase/server";

/**
 * Restaurant Dashboard recycle bin — tenant-owned snapshot/restore.
 *
 * Mirrors the Super Admin Trash semantics (capture a sanitized snapshot on
 * delete, restore by re-inserting the original row, permanent delete discards
 * it) but every row is stamped with the caller's own `restaurant_id` and RLS
 * keeps each restaurant to its own records. The platform Trash (service-role,
 * no restaurant_id) is never readable here.
 *
 * Secrets are never captured: any key that looks like a secret is stripped
 * before the snapshot is written.
 */

export interface TrashRecord {
  id: string;
  entity_type: string;
  entity_id: string;
  module: string;
  record_type: string;
  record_name: string;
  deletion_reason: string;
  deleted_by_name: string;
  deleted_at: string;
  status: "deleted" | "restored" | "permanently_deleted";
  snapshot: { row?: Record<string, unknown> } | null;
}

interface EntityMeta {
  table: string;
  nameField: string;
  module: string;
  recordType: string;
}

/** Restaurant entity types that may be captured, with their restore target. */
export const TRASH_ENTITIES: Record<string, EntityMeta> = {
  coupons: { table: "coupons", nameField: "code", module: "Coupons", recordType: "Coupon" },
  reviews: { table: "reviews", nameField: "id", module: "Ratings", recordType: "Review" },
};

const SECRET_KEY = /secret|password|passwd|token|api[_-]?key|private[_-]?key/i;

function sanitize(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (SECRET_KEY.test(k)) continue;
    out[k] = v;
  }
  return out;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

async function actorName(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.email || "Restaurant Admin";
}

/**
 * Capture a deleted row into the restaurant's recycle bin. Called by module
 * delete actions before the row is removed. Best-effort by design: a trash
 * failure must never block the user's delete.
 */
export async function recordTrash(input: {
  entityType: keyof typeof TRASH_ENTITIES | string;
  entityId: string;
  row: Record<string, unknown>;
  reason?: string;
}): Promise<void> {
  try {
    const meta = TRASH_ENTITIES[input.entityType];
    if (!meta) return;
    const restaurantId = await currentRestaurantId();
    if (!restaurantId) return;

    const supabase = await createClient();
    const name = await actorName();
    const raw = input.row[meta.nameField];
    const recordName = raw != null && String(raw) ? String(raw) : input.entityId;

    await supabase.from("trash_records").insert({
      restaurant_id: restaurantId,
      entity_type: input.entityType,
      entity_id: input.entityId,
      module: meta.module,
      record_type: meta.recordType,
      record_name: recordName,
      snapshot: { row: sanitize(input.row) },
      deleted_by_name: name,
      deletion_reason: (input.reason ?? "").trim(),
      status: "deleted",
    });
  } catch {
    /* never block the delete */
  }
}

export async function listTrash(): Promise<TrashRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trash_records")
    .select(
      "id, entity_type, entity_id, module, record_type, record_name, deletion_reason, deleted_by_name, deleted_at, status, snapshot"
    )
    .order("deleted_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data as TrashRecord[]) || [];
}

/** Re-insert the captured row with its ORIGINAL primary key, then mark restored. */
export async function restoreTrash(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: record, error } = await supabase
    .from("trash_records")
    .select("id, entity_type, status, snapshot")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!record) throw new Error("Trash record not found.");
  if (record.status !== "deleted") throw new Error("This record is not restorable.");

  const meta = TRASH_ENTITIES[record.entity_type as string];
  if (!meta) throw new Error("This record type cannot be restored.");
  const row = (record.snapshot as { row?: Record<string, unknown> } | null)?.row;
  if (!row) throw new Error("No snapshot is available to restore.");

  // RLS on the target table rejects any row that is not this restaurant's.
  const { error: insertErr } = await supabase.from(meta.table).insert(row);
  if (insertErr) throw new Error(insertErr.message);

  const { error: markErr } = await supabase
    .from("trash_records")
    .update({ status: "restored", restored_at: new Date().toISOString(), restored_by_name: await actorName() })
    .eq("id", id);
  if (markErr) throw new Error(markErr.message);
}

/** Discard the snapshot for good and remove the trash row. */
export async function purgeTrash(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("trash_records").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
