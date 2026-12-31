import { createClient } from "@/lib/supabase/server";

/**
 * Logs a price change event to `price_history`.
 * Called from item update actions when price/mrp changes.
 */
export async function logPriceHistory(opts: {
  item_name: string;
  shop_price_change: string;
  offer_price_change: string;
  mrp_change: string;
  updated_by: string;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from("price_history").insert({
    item_name: opts.item_name,
    shop_price_change: opts.shop_price_change,
    offer_price_change: opts.offer_price_change,
    mrp_change: opts.mrp_change,
    updated_by: opts.updated_by,
    timestamp: new Date().toISOString(),
  });
  if (error) console.error("Failed to log price history:", error);
}

/**
 * Records a successful login in `login_history`, resolving the roster display
 * name first. Called from the login flow after OTP verification.
 */
export async function recordLogin(opts: {
  staff_member: string;
  login_method: string;
}) {
  const supabase = await createClient();

  const { data: member } = await supabase
    .from("restaurant_admin_users")
    .select("full_name")
    .or(`email.eq.${opts.staff_member},mobile.eq.${opts.staff_member}`)
    .maybeSingle();

  const { error } = await supabase.from("login_history").insert({
    staff_member: member?.full_name || opts.staff_member,
    action: "Logged In",
    login_method: opts.login_method,
    device: "Web",
    ip_address: "—",
    timestamp: new Date().toISOString(),
  });
  if (error) console.error("Failed to record login:", error);
}

/**
 * Logs a user action to `user_history`.
 * Called from various mutation actions (create/update/delete item, coupon, etc.)
 */
export async function logUserHistory(opts: {
  username: string;
  action: string;
  details: string;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from("user_history").insert({
    username: opts.username,
    action: opts.action,
    details: opts.details,
    timestamp: new Date().toISOString(),
  });
  if (error) console.error("Failed to log user history:", error);
}

/**
 * Returns the current user's display name (email or phone) for logging.
 * Falls back to "Unknown" if the session cannot be resolved.
 */
export async function getCurrentUserName(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "Unknown";
  return user.email || user.phone || "Unknown";
}
