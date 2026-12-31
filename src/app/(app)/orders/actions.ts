"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import { PAGE_SIZE, type Paged } from "@/lib/pagination";
import type { Order } from "@/components/orders/types";
import { invalidateOrderState } from "@/lib/redis/invalidate";
import engine from "@/lib/redis/cache-engine";
import { RD_TTL } from "@/lib/redis/cache-ttl";
import { filterHash } from "@/lib/redis/cache-keys";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

/** Rows plus the exact count of the whole filtered dataset, in one RLS query. */
export async function getOrders(
  filters?: { status?: string; search?: string; dateFrom?: string; dateTo?: string },
  limit: number = PAGE_SIZE,
  offset: number = 0
): Promise<Paged<Order>> {
  const restaurantId = await currentRestaurantId();
  const loader = async (): Promise<Paged<Order>> => {
    const supabase = await createClient();
    let query = supabase
      .from("orders")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });

    // Online orders are written before the money is confirmed. Until the
    // Cashfree webhook/status check marks them paid they are NOT restaurant
    // orders yet — an abandoned payment must never show up for staff. COD and
    // legacy rows (payment_method null) stay visible, and a paid online order
    // appears the moment its payment is confirmed.
    query = query.or(
      "payment_method.is.null,payment_method.neq.online,payment_status.eq.paid"
    );

    if (filters?.status && filters.status !== "all") {
      query = query.eq("status", filters.status);
    }
    if (filters?.dateFrom) {
      query = query.gte("created_at", filters.dateFrom);
    }
    if (filters?.dateTo) {
      query = query.lte("created_at", filters.dateTo);
    }
    if (filters?.search) {
      const q = filters.search;
      query = query.or(`order_code.ilike.%${q}%,customer_name.ilike.%${q}%,customer_mobile.ilike.%${q}%`);
    }

    query = query.range(offset, offset + limit - 1);

    const { data, error, count } = await query;
    if (error) throw error;
    const orders = (data ?? []) as Order[];
    if (orders.length === 0) return { rows: orders, total: count ?? 0 };

    // deliveries has no FK to orders — linked by order_code. Rider name comes
    // from the deliveries→riders FK PostgREST can join in one query.
    const { data: deliveries } = await supabase
      .from("deliveries")
      .select("order_code, rider:riders(name)")
      .in("order_code", orders.map((o) => o.order_code));
    const riderByCode = new Map<string, string | null>();
    for (const d of (deliveries || []) as { order_code: string; rider: unknown }[]) {
      const rider = Array.isArray(d.rider) ? d.rider[0] : d.rider;
      if (rider && typeof rider === "object" && "name" in rider) {
        riderByCode.set(d.order_code, String((rider as { name: unknown }).name));
      }
    }
    return {
      rows: orders.map((o) => ({ ...o, rider_name: riderByCode.get(o.order_code) ?? null })),
      total: count ?? 0,
    };
  };

  if (!restaurantId) return loader();
  return engine.cached({
    restaurantId,
    resource: "orders",
    ttl: RD_TTL.orderList,
    parts: [
      filterHash({
        status: filters?.status ?? "",
        search: filters?.search ?? "",
        dateFrom: filters?.dateFrom ?? "",
        dateTo: filters?.dateTo ?? "",
        limit,
        offset,
      }),
    ],
    load: loader,
  });
}

export async function updateOrderStatus(id: string, status: string): Promise<void> {
  await requirePageEdit("Orders");
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("orders")
    .select("order_code")
    .eq("id", id)
    .single();
  const { error } = await supabase
    .from("orders")
    .update({ status })
    .eq("id", id);
  // The DB guard rejects illegal transitions (backward steps, changes on
  // terminal orders) — surface its message instead of a generic failure.
  if (error) throw new Error(error.message);

  // Staff moving the order forward must move its delivery too (linked by
  // order_code). Cancel/reject is already mirrored by the DB trigger.
  if (!order) return;
  if (status === "preparing") {
    await supabase.functions.invoke("rider-order-dispatch", {
      body: { order_code: order.order_code, action: "dispatch" },
    }).catch(() => {});
  } else if (status === "cancelled" || status === "rejected") {
    await supabase.functions.invoke("rider-order-dispatch", {
      body: { order_code: order.order_code, action: "cancel_alert", reason: "cancelled" },
    }).catch(() => {});
  } else if (status === "out_for_delivery") {
    await supabase
      .from("deliveries")
      .update({ status: "out_for_delivery", out_for_delivery_at: new Date().toISOString() })
      .eq("order_code", order.order_code);
  } else if (status === "delivered") {
    await supabase
      .from("deliveries")
      .update({ status: "delivered", delivered_at: new Date().toISOString() })
      .eq("order_code", order.order_code);
  }

  // Cache invalidation runs only AFTER the commit succeeded. Tenant-scoped.
  const rid = await currentRestaurantId();
  if (rid) void invalidateOrderState(rid);
}

export interface OrderStatusEvent {
  status: string;
  created_at: string;
}

export async function getOrderStatusHistory(orderId: string): Promise<OrderStatusEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_status_history")
    .select("status, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true });
  if (error) return [];
  return (data || []) as OrderStatusEvent[];
}
