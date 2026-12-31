"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageLevel } from "@/lib/require-access";

export interface CustomerOrderSummary {
  id: string;
  order_code: string;
  status: string;
  final_total: number;
  payment_method: string | null;
  payment_status: string | null;
  item_count: number;
  items_preview: string;
  delivery_address: string | null;
  created_at: string;
}

export interface CustomerRecord {
  key: string;
  name: string;
  phone: string;
  has_profile: boolean;
  date_of_birth: string | null;
  gender: string | null;
  avatar_url: string | null;
  customer_type: "loyal" | "first_order" | "registered";
  total_orders: number;
  delivered_orders: number;
  cancelled_orders: number;
  active_orders: number;
  total_spent: number;
  last_order_at: string | null;
  first_order_at: string | null;
  joined_at: string | null;
  latest_address: string | null;
  addresses: string[];
  recent_orders: CustomerOrderSummary[];
}

export interface CustomersSummary {
  total_customers: number;
  loyal_customers: number;
  with_profile: number;
  new_this_month: number;
  total_revenue: number;
}

export interface CustomersResponse {
  customers: CustomerRecord[];
  summary: CustomersSummary;
}

interface RawProfile {
  id: string;
  phone: string | null;
  full_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  avatar_url: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface RawOrderItem {
  name?: string;
  quantity?: number;
}

interface RawOrder {
  id: string;
  order_code: string;
  status: string;
  customer_name: string | null;
  customer_mobile: string | null;
  final_total: number | string | null;
  payment_method: string | null;
  payment_status: string | null;
  items: RawOrderItem[] | null;
  delivery_address: string | null;
  created_at: string;
}

function normalizePhone(raw: string | null | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

function toNumber(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function buildItemsPreview(items: RawOrderItem[] | null | undefined): {
  count: number;
  preview: string;
} {
  if (!Array.isArray(items) || items.length === 0) {
    return { count: 0, preview: "—" };
  }
  const count = items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity ?? 1) || 1), 0);
  const names = items
    .map((item) => String(item.name ?? "").trim())
    .filter(Boolean);
  if (names.length === 0) return { count, preview: `${count} item${count === 1 ? "" : "s"}` };
  if (names.length <= 2) return { count, preview: names.join(", ") };
  return { count, preview: `${names.slice(0, 2).join(", ")} +${names.length - 2} more` };
}

export async function getCustomers(): Promise<CustomersResponse> {
  await requirePageLevel("Customers", "view");
  const supabase = await createClient();

  const { data: rid } = await supabase.rpc("current_restaurant_id");
  const restaurantId = typeof rid === "string" && rid ? rid : null;

  let profilesQuery = supabase
    .from("customer_profiles")
    .select("id, phone, full_name, date_of_birth, gender, avatar_url, created_at, updated_at")
    .order("created_at", { ascending: false });

  let ordersQuery = supabase
    .from("orders")
    .select(
      "id, order_code, status, customer_name, customer_mobile, final_total, payment_method, payment_status, items, delivery_address, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(2000);

  if (restaurantId) {
    profilesQuery = profilesQuery.eq("restaurant_id", restaurantId);
    ordersQuery = ordersQuery.eq("restaurant_id", restaurantId);
  }

  const [{ data: profilesData, error: profilesErr }, { data: ordersData, error: ordersErr }] =
    await Promise.all([profilesQuery, ordersQuery]);

  if (profilesErr) {
    console.warn("[customers] customer_profiles read warning:", profilesErr.message);
  }
  if (ordersErr) {
    throw new Error(ordersErr.message);
  }

  const map = new Map<string, CustomerRecord>();

  const ensureCustomer = (phoneRaw: string | null | undefined, fallbackName: string | null | undefined) => {
    const phone = normalizePhone(phoneRaw);
    const cleanedName = String(fallbackName ?? "").trim();
    const key = phone || (cleanedName ? `name:${cleanedName.toLowerCase()}` : "unknown");

    let rec = map.get(key);
    if (!rec) {
      rec = {
        key,
        name: cleanedName || "Customer",
        phone,
        has_profile: false,
        date_of_birth: null,
        gender: null,
        avatar_url: null,
        customer_type: "registered",
        total_orders: 0,
        delivered_orders: 0,
        cancelled_orders: 0,
        active_orders: 0,
        total_spent: 0,
        last_order_at: null,
        first_order_at: null,
        joined_at: null,
        latest_address: null,
        addresses: [],
        recent_orders: [],
      };
      map.set(key, rec);
    }
    return rec;
  };

  for (const p of (profilesData ?? []) as RawProfile[]) {
    const rec = ensureCustomer(p.phone, p.full_name);
    rec.has_profile = true;
    if (p.full_name?.trim()) rec.name = p.full_name.trim();
    if (p.date_of_birth) rec.date_of_birth = p.date_of_birth;
    if (p.gender) rec.gender = p.gender;
    if (p.avatar_url) rec.avatar_url = p.avatar_url;
    if (p.created_at) rec.joined_at = p.created_at;
  }

  for (const o of (ordersData ?? []) as RawOrder[]) {
    // Skip unpaid online attempts so abandoned checkouts don't inflate stats.
    if (o.payment_method === "online" && o.payment_status !== "paid") continue;

    const rec = ensureCustomer(o.customer_mobile, o.customer_name);

    // Only fill name from orders if no real profile name is set (or current is placeholder).
    const orderName = String(o.customer_name ?? "").trim();
    if (
      orderName &&
      (!rec.has_profile || !rec.name || rec.name.toLowerCase() === "customer") &&
      (rec.name.toLowerCase() === "customer" || !rec.name)
    ) {
      rec.name = orderName;
    }

    const total = toNumber(o.final_total);
    rec.total_orders += 1;

    if (o.status === "delivered") {
      rec.delivered_orders += 1;
      rec.total_spent += total;
    } else if (o.status === "cancelled" || o.status === "rejected") {
      rec.cancelled_orders += 1;
    } else {
      rec.active_orders += 1;
      rec.total_spent += total;
    }

    if (!rec.last_order_at || o.created_at > rec.last_order_at) {
      rec.last_order_at = o.created_at;
    }
    if (!rec.first_order_at || o.created_at < rec.first_order_at) {
      rec.first_order_at = o.created_at;
    }

    const addr = String(o.delivery_address ?? "").trim();
    if (addr) {
      if (!rec.latest_address) rec.latest_address = addr;
      if (!rec.addresses.includes(addr)) rec.addresses.push(addr);
    }

    if (rec.recent_orders.length < 15) {
      const { count, preview } = buildItemsPreview(o.items);
      rec.recent_orders.push({
        id: o.id,
        order_code: o.order_code,
        status: o.status,
        final_total: total,
        payment_method: o.payment_method,
        payment_status: o.payment_status,
        item_count: count,
        items_preview: preview,
        delivery_address: addr || null,
        created_at: o.created_at,
      });
    }
  }

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const customers = Array.from(map.values())
    .map((c) => ({
      ...c,
      customer_type:
        c.total_orders >= 2
          ? ("loyal" as const)
          : c.total_orders === 1
          ? ("first_order" as const)
          : ("registered" as const),
      joined_at: c.joined_at ?? c.first_order_at,
    }))
    .sort((a, b) => {
      const at = a.last_order_at ?? a.joined_at ?? "";
      const bt = b.last_order_at ?? b.joined_at ?? "";
      return bt.localeCompare(at);
    });

  const summary: CustomersSummary = {
    total_customers: customers.length,
    loyal_customers: customers.filter((c) => c.customer_type === "loyal").length,
    with_profile: customers.filter((c) => c.has_profile).length,
    new_this_month: customers.filter((c) => (c.joined_at ?? "") >= monthStart).length,
    total_revenue: customers.reduce((sum, c) => sum + c.total_spent, 0),
  };

  return { customers, summary };
}
