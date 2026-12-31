"use server";

import { createClient } from "@/lib/supabase/server";
import engine from "@/lib/redis/cache-engine";
import { RD_TTL } from "@/lib/redis/cache-ttl";
import { filterHash } from "@/lib/redis/cache-keys";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

export interface DailyReport {
  id: string;
  report_date: string;
  month_key: string;
  online_sale: number;
  offline_sale: number;
  expense: number;
  employee_cost: number;
  advance_taken: number;
  net: number;
}

export interface TopItem {
  id: string;
  month_key: string;
  rank_number: number;
  name: string;
  sold: number;
  revenue: number;
}

export async function getDailyReports(monthKey: string): Promise<DailyReport[]> {
  const restaurantId = await currentRestaurantId();
  const loader = async (): Promise<DailyReport[]> => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("daily_reports")
      .select("*")
      .eq("month_key", monthKey)
      .order("report_date", { ascending: true });
    return (data || []) as DailyReport[];
  };
  if (!restaurantId) return loader();
  return engine.cached({
    restaurantId,
    resource: "analytics",
    ttl: RD_TTL.analytics,
    parts: [filterHash({ kind: "daily_reports", monthKey })],
    load: loader,
  });
}

export async function getTopItems(monthKey: string): Promise<TopItem[]> {
  const restaurantId = await currentRestaurantId();
  const loader = async (): Promise<TopItem[]> => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("top_items")
      .select("*")
      .eq("month_key", monthKey)
      .order("rank_number", { ascending: true });
    return (data || []) as TopItem[];
  };
  if (!restaurantId) return loader();
  return engine.cached({
    restaurantId,
    resource: "analytics",
    ttl: RD_TTL.analytics,
    parts: [filterHash({ kind: "top_items", monthKey })],
    load: loader,
  });
}

export async function getAvailableMonths(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("daily_reports")
    .select("month_key")
    .order("month_key", { ascending: false });
  const months = [...new Set((data || []).map((r: { month_key: string }) => r.month_key))];
  return months;
}
