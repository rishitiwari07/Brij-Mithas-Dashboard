export type RiderStatus = "online" | "offline" | "on_delivery" | "inactive";
export type DeliveryStatus = "pending" | "assigned" | "accepted" | "arrived_at_pickup" | "picked_up" | "out_for_delivery" | "arrived_at_drop" | "delivered" | "cancelled";
export type PaymentMethod = "cash" | "upi" | "bank_transfer";
export type PaymentType = "cod" | "online" | "paid";
export type SettlementStatus = "pending_verification" | "verified" | "rejected";

export interface Rider {
  id: string;
  rider_code: string;
  name: string;
  mobile: string;
  email: string | null;
  status: RiderStatus;
  vehicle_type: "bike" | "scooter" | "cycle" | "other";
  vehicle_number: string | null;
  avatar_color: string;
  is_active: boolean;
  created_at: string;
}

export interface Delivery {
  id: string;
  order_code: string;
  rider_id: string | null;
  customer_name: string;
  customer_mobile: string;
  address: string;
  status: DeliveryStatus;
  amount: number;
  payment_method: PaymentType;
  cod_collected: number;
  cod_collection_method?: "cash" | "qr" | null;
  cod_payment_status?: "pending" | "paid" | "failed";
  cod_qr_reference?: string | null;
  assigned_at: string;
  accepted_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface RiderCollection {
  id: string;
  rider_id: string;
  order_id: string | null;
  amount: number;
  collected_at: string;
  created_at: string;
}

export interface RiderSettlement {
  id: string;
  rider_id: string;
  amount: number;
  payment_method: PaymentMethod;
  status: SettlementStatus;
  submitted_at: string;
  verified_at: string | null;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface RiderLedgerEntry {
  id: string;
  rider_id: string;
  type: "collection" | "settlement";
  amount: number;
  order_id: string | null;
  settlement_id: string | null;
  created_at: string;
}

export type NewRiderPayload = {
  name: string;
  mobile: string;
  email?: string;
  vehicle_type: string;
  vehicle_number?: string;
};

export type NewSettlementPayload = {
  rider_id: string;
  amount: number;
  payment_method: PaymentMethod;
  reference?: string;
  notes?: string;
};

export const RIDER_STATUS_CONFIG: Record<RiderStatus, { label: string; color: string; dot: string }> = {
  online: { label: "Online", color: "text-success", dot: "bg-success" },
  offline: { label: "Offline", color: "text-muted-2", dot: "bg-muted-2" },
  on_delivery: { label: "On Delivery", color: "text-warning", dot: "bg-[#c2410c]" },
  inactive: { label: "Inactive", color: "text-danger", dot: "bg-[#dc2626]" },
};

export const DELIVERY_STATUS_CONFIG: Record<DeliveryStatus, { label: string; bg: string; text: string }> = {
  pending: { label: "Pending Acceptance", bg: "bg-warning-light", text: "text-warning" },
  assigned: { label: "Assigned", bg: "bg-info-light", text: "text-info" },
  accepted: { label: "Accepted", bg: "bg-info-light", text: "text-info" },
  arrived_at_pickup: { label: "Arrived at Pickup", bg: "bg-info-light", text: "text-info" },
  picked_up: { label: "Picked Up", bg: "bg-warning-light", text: "text-warning" },
  out_for_delivery: { label: "Out for Delivery", bg: "bg-brandsoft", text: "text-brand" },
  arrived_at_drop: { label: "Arrived at Drop", bg: "bg-brandsoft", text: "text-brand" },
  delivered: { label: "Delivered", bg: "bg-success-light", text: "text-success" },
  cancelled: { label: "Cancelled", bg: "bg-danger-light", text: "text-danger" },
};

export const SETTLEMENT_STATUS_CONFIG: Record<SettlementStatus, { label: string; bg: string; text: string }> = {
  pending_verification: { label: "Pending Verification", bg: "bg-warning-light", text: "text-warning" },
  verified: { label: "Verified", bg: "bg-success-light", text: "text-success" },
  rejected: { label: "Rejected", bg: "bg-danger-light", text: "text-danger" },
};
