"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit, requirePageManager } from "@/lib/require-access";
import {
  CUSTOMER_TICKET_DOMAIN,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type SupportEvent,
  type SupportFilters,
  type SupportMessage,
  type SupportTicket,
  type TicketPriority,
  type TicketStatus,
} from "./shared";
import {
  audit,
  currentMemberName,
  currentRestaurantId,
  currentRestaurantName,
  flattenTicket,
  maskPhone,
  newCustomerTicketCode,
  normalizeIndianPhone,
} from "./server";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";

/**
 * Restaurant Dashboard Support server actions — the customer-request inbox.
 *
 * Every read/write goes through the caller's session client, so Supabase RLS
 * enforces tenant scope (`private.visible_restaurant`): a restaurant member can
 * only ever touch rows whose `restaurant_id` is their own. No `restaurant_id`
 * is accepted from the client — the database resolves it from the session, and
 * the insert policies reject anything else.
 *
 * Every query filters on the customer domain, so this inbox only ever shows
 * requests customers raised from the branded app.
 *
 * Write permission is enforced separately by `requirePageEdit`, so a `view`-only
 * member cannot reply even by calling the action directly.
 */

export async function getSupportTickets(filters?: SupportFilters): Promise<SupportTicket[]> {
  const supabase = await createClient();
  let query = supabase
    .from("support_tickets")
    .select("*")
    .eq("domain", CUSTOMER_TICKET_DOMAIN)
    .order("updated_at", { ascending: false })
    .limit(500);

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let rows = ((data as Record<string, unknown>[]) || []).map(flattenTicket);
  const q = (filters?.search || "").trim().toLowerCase();
  if (q) {
    rows = rows.filter((t) =>
      [t.code, t.subject, t.category, t.customer_name, t.customer_phone, t.order_code]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }
  return rows;
}

export async function getSupportCounts(): Promise<Record<TicketStatus, number>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_tickets")
    .select("status")
    .eq("domain", CUSTOMER_TICKET_DOMAIN);
  if (error) throw new Error(error.message);

  const counts = Object.fromEntries(TICKET_STATUSES.map((s) => [s, 0])) as Record<
    TicketStatus,
    number
  >;
  for (const row of (data as { status: string }[]) || []) {
    if (row.status in counts) counts[row.status as TicketStatus] += 1;
  }
  return counts;
}

export async function getSupportCategories(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_categories")
    .select("name")
    .order("name", { ascending: true });
  if (error) return [];
  return ((data as { name: string }[]) || []).map((r) => r.name);
}

/**
 * The restaurant raises a customer request on behalf of an app user (for
 * example when a customer calls the restaurant). The ticket lands in the same
 * customer inbox as app-raised requests, with the customer's details attached.
 */
export async function createCustomerRequest(input: {
  customerName?: string;
  phone: string;
  orderCode?: string;
  category: string;
  priority: TicketPriority;
  message: string;
}): Promise<{ id: string }> {
  await requirePageEdit("Help & Support");

  const phone = normalizeIndianPhone(input.phone);
  if (!phone) throw new Error("Enter a valid 10-digit mobile number.");
  const name = (input.customerName || "").trim();
  const message = (input.message || "").trim();
  if (!message) throw new Error("Describe the issue before submitting.");
  if (!TICKET_PRIORITIES.includes(input.priority)) throw new Error("Unknown priority.");
  const category = (input.category || "General").trim() || "General";
  const orderCode = (input.orderCode || "").trim().toUpperCase();

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) throw new Error("Your restaurant could not be resolved.");

  const supabase = await createClient();

  // Optional order link: must belong to this restaurant AND to this mobile.
  let order: { id: string; order_code: string } | null = null;
  if (orderCode) {
    const { data, error } = await supabase
      .from("orders")
      .select("id, order_code, customer_mobile")
      .eq("restaurant_id", restaurantId)
      .ilike("order_code", orderCode)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error(`Order ${orderCode} was not found.`);
    if (normalizeIndianPhone(data.customer_mobile) !== phone) {
      throw new Error("That order belongs to a different mobile number.");
    }
    order = { id: data.id as string, order_code: data.order_code as string };
  }

  const memberName = await currentMemberName();

  // Retry once on the (unlikely) code collision — codes are globally unique and
  // RLS means we cannot read other tenants' codes to pick the next one.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await supabase
      .from("support_tickets")
      .insert({
        code: newCustomerTicketCode(),
        subject: category,
        restaurant_id: restaurantId,
        requester: name || `+91 ${phone}`,
        priority: input.priority,
        status: "open",
        category,
        domain: "customer_app",
        customer_name: name || null,
        customer_phone: phone,
        order_id: order?.id ?? null,
        order_code: order?.order_code ?? null,
      })
      .select("id, code")
      .single();

    if (error) {
      if (error.code === "23505") continue;
      throw new Error(error.message);
    }

    const ticketId = data.id as string;
    await supabase.from("support_messages").insert({
      ticket_id: ticketId,
      from_name: name || `+91 ${phone}`,
      role: "customer",
      body: message,
    });
    await supabase.from("support_ticket_events").insert({
      ticket_id: ticketId,
      text: `Request created by ${memberName} on behalf of the customer`,
    });

    await audit(`Created customer request ${data.code as string} for ${maskPhone(phone)}`, {
      ticket: data.code,
      phone: maskPhone(phone),
      order: order?.order_code ?? null,
      category,
    });

    await addCustomerNotification(supabase, {
      restaurantId,
      phone,
      kind: "other",
      title: "Request created",
      body: `Your request (${category}) has been created. Our team will reply here.`,
      ticketId,
    });
    return { id: ticketId };
  }

  throw new Error("Could not allocate a ticket code. Please try again.");
}

export async function getSupportTicket(id: string): Promise<SupportTicket | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("id", id)
    .eq("domain", CUSTOMER_TICKET_DOMAIN)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? flattenTicket(data as Record<string, unknown>) : null;
}

export async function getSupportMessages(ticketId: string): Promise<SupportMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_messages")
    .select("*")
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as SupportMessage[]) || [];
}

export async function getSupportEvents(ticketId: string): Promise<SupportEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_ticket_events")
    .select("*")
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as SupportEvent[]) || [];
}

export async function addSupportMessage(input: {
  ticketId: string;
  body: string;
  imageUrl?: string | null;
}): Promise<void> {
  await requirePageEdit("Help & Support");
  const body = (input.body || "").trim();
  const imageUrl = (input.imageUrl || "").trim() || null;
  if (!body && !imageUrl) {
    throw new Error("Write a message or attach a photo before sending.");
  }
  // A photo-only reply still needs a body; both apps hide this placeholder
  // whenever an image is attached.
  const messageBody = body || "Photo attached";

  const supabase = await createClient();
  const { data: ticket, error: readErr } = await supabase
    .from("support_tickets")
    .select("code, status, domain, customer_phone")
    .eq("id", input.ticketId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.domain !== CUSTOMER_TICKET_DOMAIN) throw new Error("Ticket not found.");
  if (ticket.status === "closed") throw new Error("This request is closed.");

  const memberName = await currentMemberName();
  // Customers see the restaurant, never an individual employee's name.
  const from = (await currentRestaurantName()) || memberName;

  const { error } = await supabase.from("support_messages").insert({
    ticket_id: input.ticketId,
    from_name: from,
    role: "agent",
    body: messageBody,
    image_url: imageUrl,
  });
  if (error) throw new Error(error.message);

  // Replying never changes the ticket lifecycle — status/priority moves are
  // manager-only (see setSupportTicketStatus) and the DB guard enforces it.
  await supabase.from("support_ticket_events").insert({
    ticket_id: input.ticketId,
    text: `Reply sent to the customer by ${memberName}`,
  });

  await audit(`Replied to customer request ${ticket.code as string}`, {
    ticket: ticket.code,
  });

  const phone = (ticket.customer_phone as string | null) ?? "";
  if (phone) {
    await addCustomerNotification(supabase, {
      restaurantId: await currentRestaurantId().then((id) => id ?? ""),
      phone,
      kind: "reply",
      title: `New reply from ${from}`,
      body: messageBody,
      ticketId: input.ticketId,
    });
  }
}

/** Result of a support photo upload — never throws, so the UI can show why. */
export type UploadSupportImageResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Uploads one photo for a support reply to R2 and returns its public URL.
 *
 * The file is validated and converted to WebP server-side (1MB input cap); the
 * browser's MIME type and file name are never trusted. The URL is then stored
 * on the message row by `addSupportMessage`, exactly like the customer app's
 * uploads, so both sides render the same attachment shape.
 */
export async function uploadSupportImageAction(
  formData: FormData
): Promise<UploadSupportImageResult> {
  await requirePageEdit("Help & Support");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }

  const prepared = await prepareImageUpload(file, {
    maxInputBytes: 1024 * 1024,
    tooLargeMessage: "Image must be 1MB or smaller.",
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  const restaurantId = await currentRestaurantId();
  const prefix = restaurantId ? `support/${restaurantId}` : "support";

  try {
    const stored = await uploadPreparedImageToR2(prefix, prepared.image);
    return { ok: true, url: stored.url };
  } catch (error) {
    console.error("R2 support image upload failed:", error);
    return { ok: false, error: "Image upload failed. Please try again." };
  }
}

/**
 * Inserts a notification row for the customer (best-effort). The customer app
 * reads these through `customer_notifications`.
 */
async function addCustomerNotification(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: {
    restaurantId: string;
    phone: string;
    kind: "reply" | "status" | "refund" | "other";
    title: string;
    body: string;
    ticketId?: string | null;
  }
): Promise<void> {
  try {
    await supabase.from("customer_notifications").insert({
      restaurant_id: input.restaurantId,
      customer_phone: input.phone,
      kind: input.kind,
      title: input.title.slice(0, 120),
      body: input.body.slice(0, 300),
      ticket_id: input.ticketId ?? null,
    });
  } catch {
    /* notifications never block the main mutation */
  }
}

/**
 * Update a CUSTOMER request's status. Manager-only per Role & Access.
 */
export async function setSupportTicketStatus(input: {
  ticketId: string;
  status: TicketStatus;
}): Promise<void> {
  await requirePageManager("Help & Support");
  if (!TICKET_STATUSES.includes(input.status)) {
    throw new Error("Unknown status.");
  }

  const supabase = await createClient();
  const { data: ticket, error: readErr } = await supabase
    .from("support_tickets")
    .select("code, status, domain, customer_phone")
    .eq("id", input.ticketId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.domain !== CUSTOMER_TICKET_DOMAIN) {
    throw new Error("Only customer requests can be moved here.");
  }
  if (ticket.status === input.status) return;

  const { error } = await supabase
    .from("support_tickets")
    .update({ status: input.status })
    .eq("id", input.ticketId);
  if (error) throw new Error(error.message);

  const actor = await currentMemberName();
  await supabase.from("support_ticket_events").insert({
    ticket_id: input.ticketId,
    text: `Marked ${STATUS_LABELS[input.status].toLowerCase()} by ${actor}`,
  });
  await audit(`Marked customer request ${ticket.code as string} as ${input.status}`, {
    ticket: ticket.code,
    status: input.status,
  });

  const phone = (ticket.customer_phone as string | null) ?? "";
  if (phone) {
    await addCustomerNotification(supabase, {
      restaurantId: await currentRestaurantId().then((id) => id ?? ""),
      phone,
      kind: "status",
      title: "Request status changed",
      body: `Your request ${ticket.code as string} is now ${
        STATUS_LABELS[input.status]
      }.`,
      ticketId: input.ticketId,
    });
  }
}

/**
 * Update a CUSTOMER request's priority. Manager-only per Role & Access.
 */
export async function updateSupportTicketPriority(input: {
  ticketId: string;
  priority: TicketPriority;
}): Promise<void> {
  await requirePageManager("Help & Support");
  if (!TICKET_PRIORITIES.includes(input.priority)) {
    throw new Error("Unknown priority.");
  }

  const supabase = await createClient();
  const { data: ticket, error: readErr } = await supabase
    .from("support_tickets")
    .select("code, priority, domain")
    .eq("id", input.ticketId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.domain !== CUSTOMER_TICKET_DOMAIN) {
    throw new Error("Only customer requests can be moved here.");
  }
  if (ticket.priority === input.priority) return;

  const { error } = await supabase
    .from("support_tickets")
    .update({ priority: input.priority })
    .eq("id", input.ticketId);
  if (error) throw new Error(error.message);

  const actor = await currentMemberName();
  await supabase.from("support_ticket_events").insert({
    ticket_id: input.ticketId,
    text: `Priority changed to ${PRIORITY_LABELS[input.priority].toLowerCase()} by ${actor}`,
  });
  await audit(`Changed priority of customer request ${ticket.code as string}`, {
    ticket: ticket.code,
    priority: input.priority,
  });
}
