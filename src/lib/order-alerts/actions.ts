"use server";

import { createClient } from "@/lib/supabase/server";
import { toAnnouncementLanguage, type AnnouncementLanguage } from "./announcement";
import {
  DEFAULT_ORDER_NOTIFICATION_MODE,
  toOrderNotificationMode,
  type OrderNotificationMode,
} from "./types";

/**
 * Server config for the app-level Order Alerts engine.
 *
 * Read-only, tenant-scoped exactly like the Settings actions: the restaurant is
 * resolved from the caller's session via `current_restaurant_id()` — never from
 * the client. Failures fall back to the silent-safe default (ring only) rather
 * than blocking the dashboard.
 */
export interface OrderAlertsConfig {
  mode: OrderNotificationMode;
  currency: string;
  /** The saved workspace language — real announcements follow it. */
  language: AnnouncementLanguage;
}

export async function getOrderAlertsConfig(): Promise<OrderAlertsConfig> {
  try {
    const supabase = await createClient();
    const { data: restaurantId } = await supabase.rpc("current_restaurant_id");
    if (!restaurantId) {
      return { mode: DEFAULT_ORDER_NOTIFICATION_MODE, currency: "INR", language: "english" };
    }

    const { data } = await supabase
      .from("restaurant_settings")
      .select("notifications, workspace")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    const notifications = (data?.notifications ?? {}) as Record<string, unknown>;
    const workspace = (data?.workspace ?? {}) as Record<string, unknown>;
    return {
      mode: toOrderNotificationMode(notifications.order_notification_mode),
      currency:
        typeof workspace.currency === "string" && workspace.currency.trim()
          ? workspace.currency.trim()
          : "INR",
      language: toAnnouncementLanguage(workspace.language),
    };
  } catch {
    return { mode: DEFAULT_ORDER_NOTIFICATION_MODE, currency: "INR", language: "english" };
  }
}
