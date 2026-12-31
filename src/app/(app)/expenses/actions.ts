"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePageEdit, requirePageLevel } from "@/lib/require-access";

export type ExpenseCategory = {
  id: string;
  name: string;
  created_at: string;
};

export type Expense = {
  id: string;
  category_id: string;
  category_name: string;
  vendor: string;
  amount: number;
  date: string;
  method: string;
  status: "paid" | "pending";
  notes: string;
  created_at: string;
};

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * The caller's restaurant, derived server-side (never from the browser).
 * Expenses are restaurant-owned rows, so every read and write is scoped to it.
 */
async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data.length > 0 ? data : null;
}

export async function getExpenseCategories(): Promise<ExpenseCategory[]> {
  await requirePageLevel("Expenses", "view");
  const supabase = await createClient();
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return [];
  const { data, error } = await supabase
    .from("expense_categories")
    .select("id,name,created_at")
    .eq("restaurant_id", restaurantId)
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as ExpenseCategory[];
}

export async function getExpenses(filters?: { from?: string; to?: string; categoryId?: string; status?: string }): Promise<Expense[]> {
  await requirePageLevel("Expenses", "view");
  const supabase = await createClient();
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return [];
  let q = supabase
    .from("expenses")
    .select("id,category_id,vendor,amount,date,method,status,notes,created_at")
    .eq("restaurant_id", restaurantId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  if (filters?.from) q = q.gte("date", filters.from);
  if (filters?.to) q = q.lte("date", filters.to);
  if (filters?.categoryId) q = q.eq("category_id", filters.categoryId);
  if (filters?.status) q = q.eq("status", filters.status);
  const { data, error } = await q.limit(500);
  if (error) throw new Error(error.message);

  const cats = await getExpenseCategories();
  const nameById = new Map(cats.map((c) => [c.id, c.name]));
  return (data ?? []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    category_id: String(r.category_id),
    category_name: nameById.get(String(r.category_id)) ?? "Uncategorized",
    vendor: (r.vendor as string) ?? "",
    amount: num(r.amount),
    date: String(r.date),
    method: (r.method as string) ?? "UPI",
    status: (r.status === "pending" ? "pending" : "paid") as "paid" | "pending",
    notes: (r.notes as string) ?? "",
    created_at: String(r.created_at),
  }));
}

export async function createExpense(input: { category_id: string; vendor: string; amount: number; date: string; method: string; status: string; notes: string }) {
  await requirePageEdit("Expenses");
  const supabase = await createClient();
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter a valid amount." };
  if (!input.category_id) return { error: "Select a category." };
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return { error: "Could not resolve your restaurant." };
  const { error } = await supabase.from("expenses").insert({
    restaurant_id: restaurantId,
    category_id: input.category_id,
    vendor: input.vendor.trim(),
    amount,
    date: input.date,
    method: input.method,
    status: input.status,
    notes: input.notes.trim(),
  });
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { ok: true };
}

export async function updateExpense(id: string, input: { category_id: string; vendor: string; amount: number; date: string; method: string; status: string; notes: string }) {
  await requirePageEdit("Expenses");
  const supabase = await createClient();
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter a valid amount." };
  const { error } = await supabase.from("expenses").update({
    category_id: input.category_id,
    vendor: input.vendor.trim(),
    amount,
    date: input.date,
    method: input.method,
    status: input.status,
    notes: input.notes.trim(),
  }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { ok: true };
}

export async function deleteExpense(id: string) {
  await requirePageEdit("Expenses");
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { ok: true };
}

export async function createExpenseCategory(name: string) {
  await requirePageEdit("Expenses");
  const supabase = await createClient();
  const trimmed = name.trim();
  if (!trimmed) return { error: "Enter a category name." };
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return { error: "Could not resolve your restaurant." };
  const { error } = await supabase
    .from("expense_categories")
    .insert({ name: trimmed, restaurant_id: restaurantId });
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { ok: true };
}

export async function updateExpenseCategory(id: string, name: string) {
  await requirePageEdit("Expenses");
  const supabase = await createClient();
  const trimmed = name.trim();
  if (!trimmed) return { error: "Enter a category name." };
  const { error } = await supabase.from("expense_categories").update({ name: trimmed }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { ok: true };
}

export async function deleteExpenseCategory(id: string) {
  await requirePageEdit("Expenses");
  const supabase = await createClient();
  if (!id) return { error: "Missing category." };
  const { count } = await supabase.from("expenses").select("id", { count: "exact", head: true }).eq("category_id", id);
  if ((count ?? 0) > 0) return { error: "Category is in use. Move its expenses first." };
  const { error } = await supabase.from("expense_categories").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { ok: true };
}
