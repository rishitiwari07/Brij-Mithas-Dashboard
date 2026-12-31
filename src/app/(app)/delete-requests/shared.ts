export type DeletionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "completed"
  | "failed";

export const DELETION_STATUSES: DeletionStatus[] = [
  "pending",
  "approved",
  "rejected",
  "completed",
  "failed",
];

export const STATUS_LABELS: Record<DeletionStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  completed: "Completed",
  failed: "Failed",
};

/** Statuses that still need a wipe (approve first, or retry after failure). */
export const RETRYABLE_STATUSES: DeletionStatus[] = ["approved", "failed"];

export interface DeletionRequest {
  id: string;
  user_id: string;
  status: DeletionStatus;
  reason: string | null;
  contact: string | null;
  admin_notes: string | null;
  last_error: string | null;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
  updated_at: string;
  email: string | null;
}

export interface DeletionFilters {
  status?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** First 8 hex chars of the uuid — same request id the user app shows. */
export function requestId(id: string): string {
  return id.replaceAll("-", "").slice(0, 8).toUpperCase();
}
