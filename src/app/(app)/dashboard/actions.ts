"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import { getHeaderIdentity } from "../profile/actions";
import engine from "@/lib/redis/cache-engine";
import { RD_TTL } from "@/lib/redis/cache-ttl";
import {
  DEFAULT_DASHBOARD_CARD_ORDER,
  isValidDashboardCardOrder,
  normalizeDashboardCardOrder,
  type DashboardCardId,
} from "@/lib/dashboard-cards";
import type { DashboardOverview } from "@/components/dashboard/dashboard-types";

/**
 * Dashboard card order — the one dashboard preference the overview screen owns.
 *
 * Stored in the existing per-tenant `app_settings` key/value table (the same
 * mechanism the App screens use), keyed by the caller's own restaurant, so:
 *
 *   * nothing new has to be provisioned — the table, its tenant RLS policies
 *     (`restaurant_id = private.current_tenant_id()`) and its updated_at
 *     trigger already exist;
 *   * the order is per restaurant, not per browser, so it survives a refresh
 *     and a new session;
 *   * it cannot clobber Settings: `restaurant_settings.workspace` is untouched.
 *
 * Writes need `edit` on Dashboard through `requirePageEdit`, the same gate the
 * rest of the dashboard's mutations use. The UI hides the control from
 * view-only members, this refuses them.
 */
const PAGE = "Dashboard";

/** `app_settings.key` — scoped further by `restaurant_id`. */
const CARD_ORDER_KEY = "dashboard_card_order";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

/** The saved order, already reconciled against the cards this build ships. */
export async function getDashboardCardOrder(): Promise<DashboardCardId[]> {
  try {
    const restaurantId = await currentRestaurantId();
    if (!restaurantId) return [...DEFAULT_DASHBOARD_CARD_ORDER];

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", CARD_ORDER_KEY)
      .maybeSingle();

    // No row yet, or a transient read failure: the default order is still a
    // usable dashboard, so the page never waits on this.
    if (error || !data) return [...DEFAULT_DASHBOARD_CARD_ORDER];

    const value = (data as { value?: unknown }).value;
    const order =
      value && typeof value === "object" && "order" in value
        ? (value as { order?: unknown }).order
        : value;

    return normalizeDashboardCardOrder(order);
  } catch {
    return [...DEFAULT_DASHBOARD_CARD_ORDER];
  }
}

/**
 * Persist a new card order for the caller's restaurant.
 *
 * The payload is validated against the card whitelist before it is written, so
 * a client cannot store unknown ids, duplicates or a partial list. On failure
 * the caller keeps its proposed order and stays in edit mode.
 */
export async function saveDashboardCardOrder(
  order: unknown
): Promise<{ ok: boolean; order?: DashboardCardId[]; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the dashboard layout.",
    };
  }

  if (!isValidDashboardCardOrder(order)) {
    return { ok: false, error: "That card order is not valid. Reload the dashboard and try again." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const value = { order, updated_at: new Date().toISOString() };
    const { error } = await supabase
      .from("app_settings")
      .upsert({ restaurant_id: restaurantId, key: CARD_ORDER_KEY, value }, {
        onConflict: "restaurant_id,key",
      });
    if (error) {
      console.error("[DASHBOARD CARD ORDER] save failed", error);
      return { ok: false, error: "Could not save the dashboard layout. Please try again." };
    }
    return { ok: true, order };
  } catch {
    return { ok: false, error: "Could not save the dashboard layout. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Real dashboard data — everything below is computed from the caller's own
// restaurant rows, never from hardcoded mock values. With no orders yet the
// numbers are simply zero; once orders arrive they become live.
// ---------------------------------------------------------------------------

const ACTIVE_STATUSES = new Set([
  "new",
  "preparing",
  "ready",
  "out_for_delivery",
]);

const NOT_REVENUE_STATUSES = new Set(["cancelled", "rejected"]);

type OrderPick = {
  id: string;
  order_code: string;
  status: string;
  customer_name: string | null;
  final_total: number | null;
  payment_status: string;
  payment_method: string | null;
  source: string;
  created_at: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function emptyOverview(): DashboardOverview {
  return {
    restaurantName: "",
    memberName: "",
    totals: {
      revenue: 0,
      orders: 0,
      pending: 0,
      todayOrders: 0,
      avgOrderValue: 0,
      monthRevenue: 0,
      lastMonthRevenue: 0,
      monthDelta: null,
      ordersMonthDelta: null,
      avgMonthDelta: null,
      onlineShare: 0,
    },
    trend: Array(7).fill(0),
    trendOrders: Array(7).fill(0),
    weeklySource: Array(4).fill({ online: 0, inStore: 0 }),
    transactions: [],
  };
}

/**
 * The real dashboard numbers, computed from the caller's restaurant rows.
 * The member name is intentionally attached AFTER cache retrieval (it is
 * per-member, not per-restaurant).
 */
async function computeDashboardOverview(restaurantId: string): Promise<Omit<DashboardOverview, "memberName">> {
  const overview = emptyOverview();
  try {
    const supabase = await createClient();
    const { data: ordersResult } = await supabase
      .from("orders")
      .select("id, order_code, status, customer_name, final_total, payment_status, payment_method, source, created_at")
      .order("created_at", { ascending: false });

    if (!ordersResult) return overview;
    // Same visibility rule as the Orders page: an online order only exists for
    // the restaurant once its payment is confirmed. Counting it earlier would
    // inflate orders/revenue with payments that may never complete.
    const rows = (ordersResult as unknown as OrderPick[]).filter(
      (row) => row.payment_method !== "online" || row.payment_status === "paid"
    );
    if (rows.length === 0) return overview;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();

    const dayKeys: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      dayKeys.push(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    }
    const revenueByDay = new Map(dayKeys.map((k) => [k, 0]));
    const ordersByDay = new Map(dayKeys.map((k) => [k, 0]));

    const WEEKS = 4;
    const weekOnline = Array(WEEKS).fill(0);
    const weekInStore = Array(WEEKS).fill(0);

    let revenue = 0;
    let validCount = 0;
    let onlineCount = 0;
    let pending = 0;
    let todayOrders = 0;
    let monthRevenue = 0;
    let lastMonthRevenue = 0;
    let monthOrders = 0;
    let lastMonthOrders = 0;
    let monthAvgRevenue = 0;
    let monthAvgCount = 0;
    let lastMonthAvgRevenue = 0;
    let lastMonthAvgCount = 0;

    for (const row of rows) {
      const status = row.status ?? "";
      overview.totals.orders += 1;
      const amount = Number(row.final_total ?? 0);
      const isRevenue = !NOT_REVENUE_STATUSES.has(status);

      if (isRevenue) {
        revenue += amount;
        validCount += 1;
        if (row.source === "online") onlineCount += 1;
        if (ACTIVE_STATUSES.has(status)) pending += 1;
      }

      const ts = new Date(row.created_at).getTime();
      if (!Number.isFinite(ts)) continue;

      if (ts >= startOfToday) todayOrders += 1;
      if (ts >= startOfMonth) {
        monthRevenue += amount;
        monthOrders += 1;
        if (isRevenue) {
          monthAvgRevenue += amount;
          monthAvgCount += 1;
        }
      } else if (ts >= startOfLastMonth) {
        lastMonthRevenue += amount;
        lastMonthOrders += 1;
        if (isRevenue) {
          lastMonthAvgRevenue += amount;
          lastMonthAvgCount += 1;
        }
      }

      const d = new Date(ts);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (revenueByDay.has(key)) {
        revenueByDay.set(key, revenueByDay.get(key)! + amount);
        ordersByDay.set(key, ordersByDay.get(key)! + 1);
      }

      const weekIndex = Math.floor((startOfToday - ts) / (7 * DAY_MS));
      if (weekIndex >= 0 && weekIndex < WEEKS) {
        const slot = WEEKS - 1 - weekIndex;
        if (row.source === "pos") weekInStore[slot] += amount;
        else weekOnline[slot] += amount;
      }
    }

    overview.totals.revenue = revenue;
    overview.totals.pending = pending;
    overview.totals.todayOrders = todayOrders;
    overview.totals.monthRevenue = monthRevenue;
    overview.totals.lastMonthRevenue = lastMonthRevenue;
    overview.totals.avgOrderValue = validCount > 0 ? revenue / validCount : 0;
    overview.totals.onlineShare = validCount > 0 ? (onlineCount / validCount) * 100 : 0;
    overview.totals.monthDelta =
      lastMonthRevenue > 0 ? ((monthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100 : null;
    overview.totals.ordersMonthDelta =
      lastMonthOrders > 0 ? ((monthOrders - lastMonthOrders) / lastMonthOrders) * 100 : null;

    const thisAvg = monthAvgCount > 0 ? monthAvgRevenue / monthAvgCount : 0;
    const lastAvg = lastMonthAvgCount > 0 ? lastMonthAvgRevenue / lastMonthAvgCount : 0;
    overview.totals.avgMonthDelta = lastAvg > 0 ? ((thisAvg - lastAvg) / lastAvg) * 100 : null;

    overview.trend = dayKeys.map((k) => revenueByDay.get(k) ?? 0);
    overview.trendOrders = dayKeys.map((k) => ordersByDay.get(k) ?? 0);
    overview.weeklySource = Array.from({ length: WEEKS }, (_, i) => ({
      online: weekOnline[i],
      inStore: weekInStore[i],
    }));

    overview.transactions = rows.slice(0, 5).map((row) => ({
      id: row.id,
      orderCode: row.order_code,
      customerName: row.customer_name ?? "",
      status: row.status as DashboardOverview["transactions"][number]["status"],
      amount: Number(row.final_total ?? 0),
      createdAt: row.created_at,
      paymentStatus: row.payment_status,
    }));

    return overview;
  } catch {
    return overview;
  }
}

/**
 * Public entry: cached read-through (tenant-scoped, short TTL). Member name is
 * fetched per-request so cached summaries never leak another staff member's
 * identity. Redis failure falls back to the direct computation.
 */
export async function getDashboardOverview(): Promise<DashboardOverview> {
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return emptyOverview();

  const [header, base] = await Promise.all([
    getHeaderIdentity().catch(() => null),
    engine.cached({
      restaurantId,
      resource: "dashboard",
      ttl: RD_TTL.dashboardSummary,
      load: () => computeDashboardOverview(restaurantId),
    }),
  ]);

  return { ...base, restaurantName: header?.restaurantName ?? "", memberName: header?.fullName ?? "" };
}
