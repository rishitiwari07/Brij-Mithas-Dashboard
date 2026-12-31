/**
 * Restaurant Dashboard Support — shared types.
 *
 * Mirrors the Super Admin Support module's vocabulary (ticket code, priority,
 * status, conversation, history) but the data is the restaurant's own
 * `support_tickets` rows, scoped by RLS to the caller's `restaurant_id`.
 * Internal platform notes (`support_ticket_notes`) are never exposed here.
 *
 * This module is the restaurant's inbox for CUSTOMER requests raised from the
 * branded app. The legacy `restaurant_app` (restaurant → platform) and
 * `platform_complaint` domains are no longer written or shown here.
 */

export type TicketStatus = "open" | "in_progress" | "waiting" | "resolved" | "closed";
export type TicketPriority = "low" | "medium" | "high" | "critical";

export const TICKET_STATUSES: TicketStatus[] = [
  "open",
  "in_progress",
  "waiting",
  "resolved",
  "closed",
];

export const TICKET_PRIORITIES: TicketPriority[] = ["low", "medium", "high", "critical"];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  waiting: "Waiting",
  resolved: "Resolved",
  closed: "Closed",
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

/** The only domain this inbox shows: customers asking the restaurant for help. */
export const CUSTOMER_TICKET_DOMAIN = "customer_app" as const;
export type TicketDomain = typeof CUSTOMER_TICKET_DOMAIN;

export interface SupportTicket {
  id: string;
  code: string;
  subject: string;
  requester: string;
  priority: TicketPriority;
  status: TicketStatus;
  category: string;
  domain: TicketDomain;
  /** Customers only: mobile number typed in the app (contact detail, never a key). */
  customer_phone?: string | null;
  customer_name?: string | null;
  order_id?: string | null;
  order_code?: string | null;
  last_message_at?: string | null;
  last_message_role?: "agent" | "customer" | null;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  from_name: string;
  role: "agent" | "customer";
  body: string;
  image_url?: string | null;
  created_at: string;
}

/**
 * Whether the ball is in the restaurant's court: a customer wrote last on a
 * customer request, so the restaurant must reply. Resolved/closed requests
 * never need attention.
 */
export function ticketNeedsAttention(ticket: SupportTicket): boolean {
  if (ticket.status === "resolved" || ticket.status === "closed") return false;
  return ticket.last_message_role === "customer";
}

export interface SupportEvent {
  id: string;
  ticket_id: string;
  text: string;
  created_at: string;
}

export interface SupportFilters {
  status?: TicketStatus | "all";
  search?: string;
}

/** Human label for a raw status/priority/enum value. */
export function pretty(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
