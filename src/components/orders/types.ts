export type OrderStatus =
  | "new"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "rejected";

export type CustomerType = "first_order" | "loyal";

export interface OrderItem {
  id: string | number;
  name: string;
  quantity: number;
  price: number;
  options?: { name?: string; label?: string }[];
}

export interface Order {
  id: string;
  order_code: string;
  status: OrderStatus;
  customer_name: string;
  customer_mobile: string;
  customer_type: CustomerType;
  customer_order_count: number;
  items: OrderItem[];
  total: number;
  discount: number;
  delivery_charge: number;
  platform_charge: number;
  final_total: number;
  payment_status: "paid" | "pending" | "failed";
  payment_method: string | null;
  delivery_address: string | null;
  notes: string | null;
  verification_code?: string | null;
  source: "online" | "pos";
  created_at: string;

  /** Assigned rider's name, joined from deliveries (linked by order_code). */
  rider_name?: string | null;
}

export const STATUS_CONFIG: Record<
  OrderStatus,
  { label: string; bg: string; text: string }
> = {
  new: { label: "NEW", bg: "bg-info-light", text: "text-info" },
  preparing: { label: "PREPARING", bg: "bg-warning-light", text: "text-warning" },
  ready: { label: "READY", bg: "bg-success-light", text: "text-success" },
  out_for_delivery: { label: "OUT FOR DELIVERY", bg: "bg-brandsoft", text: "text-brand" },
  delivered: { label: "DELIVERED", bg: "bg-success-light", text: "text-success" },
  cancelled: { label: "CANCELLED", bg: "bg-danger-light", text: "text-danger" },
  rejected: { label: "REJECTED", bg: "bg-danger-light", text: "text-danger" },
};

export type FilterStatus = OrderStatus | "all";

export const DATE_FILTERS = [
  "Today",
  "Yesterday",
  "Last 7 Days",
  "This Month",
  "Last Month",
  "Custom Date",
] as const;

export type DateFilter = (typeof DATE_FILTERS)[number];
