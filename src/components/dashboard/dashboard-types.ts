import type { OrderStatus } from "@/components/orders/types";

/** One recent order row shown in the dashboard's transactions card. */
export interface DashboardTransaction {
  id: string;
  orderCode: string;
  customerName: string;
  status: OrderStatus;
  amount: number;
  createdAt: string;
  paymentStatus: string;
}

/** Weekly online vs in-store revenue split (oldest first). */
export interface DashboardSourceWeek {
  online: number;
  inStore: number;
}

/**
 * Everything the dashboard overview renders, computed server-side from the
 * caller's own restaurant rows. Every number here is real: when there are no
 * orders yet the values are simply zero.
 */
export interface DashboardOverview {
  restaurantName: string;
  memberName: string;
  totals: {
    /** Lifetime finalized revenue (excludes cancelled/rejected orders). */
    revenue: number;
    /** Total orders placed. */
    orders: number;
    /** Orders currently in progress (new → out for delivery). */
    pending: number;
    /** Orders placed today. */
    todayOrders: number;
    /** Revenue per finalized order. */
    avgOrderValue: number;
    monthRevenue: number;
    lastMonthRevenue: number;
    /** % change vs last month; null when there is no baseline. */
    monthDelta: number | null;
    /** % change in orders placed vs last month; null when no baseline. */
    ordersMonthDelta: number | null;
    /** % change in avg order value vs last month; null when no baseline. */
    avgMonthDelta: number | null;
    /** Percentage of finalized orders placed online (0–100). */
    onlineShare: number;
  };
  /** Finalized revenue per day, last 7 days (oldest first). */
  trend: number[];
  /** Order count per day, last 7 days (oldest first). */
  trendOrders: number[];
  /** Online vs in-store finalized revenue per week, last 4 weeks. */
  weeklySource: DashboardSourceWeek[];
  transactions: DashboardTransaction[];
}
