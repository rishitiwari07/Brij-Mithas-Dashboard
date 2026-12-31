import { createClient } from "@/lib/supabase/server";
import type { SupportTicket } from "./shared";

/**
 * Server-side helpers shared by the Restaurant Dashboard customer-request
 * inbox of `/support`.
 *
 * Deliberately NOT a `"use server"` module: these are plain helpers, so nothing
 * here becomes a client-callable action — `audit()` in particular must never be
 * invocable from the browser.
 *
 * Every helper resolves identity from the caller's session (RLS is the hard
 * boundary); no `restaurant_id` is ever accepted as an argument.
 */

export function flattenTicket(row: Record<string, unknown>): SupportTicket {
  return {
    id: row.id as string,
    code: (row.code as string) || "",
    subject: (row.subject as string) || "",
    requester: (row.requester as string) || "",
    priority: ((row.priority as string) || "medium") as SupportTicket["priority"],
    status: ((row.status as string) || "open") as SupportTicket["status"],
    category: (row.category as string) || "General",
    domain: "customer_app",
    customer_phone: (row.customer_phone as string) ?? null,
    customer_name: (row.customer_name as string) ?? null,
    order_id: (row.order_id as string) ?? null,
    order_code: (row.order_code as string) ?? null,
    last_message_at: (row.last_message_at as string) ?? null,
    last_message_role:
      ((row.last_message_role as string) || null) as SupportTicket["last_message_role"],
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

/** The caller's restaurant id, resolved server-side. Never trusted from input. */
export async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

/**
 * The restaurant's public name, used as the sender name when staff reply to a
 * customer. Customers must never see an individual employee's login name.
 */
export async function currentRestaurantName(): Promise<string | null> {
  const supabase = await createClient();
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return null;
  const { data } = await supabase
    .from("restaurants")
    .select("name")
    .eq("id", restaurantId)
    .maybeSingle();
  return (data?.name as string) || null;
}

/** Display name for the signed-in member, for ticket requester + audit actor. */
export async function currentMemberName(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "Restaurant Admin";

  const selector = [user.email ? `email.eq.${user.email}` : null, user.phone ? `mobile.eq.${user.phone}` : null]
    .filter(Boolean)
    .join(",");
  if (!selector) return user.email || "Restaurant Admin";

  const { data } = await supabase
    .from("restaurant_admin_users")
    .select("full_name, email, mobile")
    .or(selector)
    .maybeSingle();

  return (
    (data?.full_name as string) ||
    (data?.email as string) ||
    user.email ||
    "Restaurant Admin"
  );
}

/** Append a tenant-scoped audit event. Best-effort: never blocks the mutation. */
export async function audit(action: string, meta: Record<string, unknown> = {}): Promise<void> {
  try {
    const supabase = await createClient();
    const restaurantId = await currentRestaurantId();
    if (!restaurantId) return;
    const actor = await currentMemberName();
    await supabase.from("audit_logs").insert({
      actor,
      action,
      module: "Support",
      restaurant_id: restaurantId,
      status: "success",
      metadata: meta,
    });
  } catch {
    /* audit is non-critical for the user action */
  }
}

/** Normalises to the last ten digits. Null unless a valid Indian mobile (6–9 start). */
export function normalizeIndianPhone(raw?: string | null): string | null {
  const digits = (raw || "").replace(/\D/g, "");
  const ten = digits.slice(-10);
  return ten.length === 10 && /^[6-9]/.test(ten) ? ten : null;
}

/** Mask a mobile for logs/audit: +91 98765 •••• 10. */
export function maskPhone(phone: string): string {
  return `+91 ${phone.slice(0, 5)} •••• ${phone.slice(-2)}`;
}

/** APP-YYYY-NNNNNN, unique per year. Random suffix avoids leaking other tenants' codes. */
export function newCustomerTicketCode(): string {
  const year = new Date().getUTCFullYear();
  const seq = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  return `APP-${year}-${seq}`;
}
