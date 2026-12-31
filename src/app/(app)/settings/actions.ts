"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import engine from "@/lib/redis/cache-engine";
import { RD_TTL } from "@/lib/redis/cache-ttl";
import { invalidateTenantResource } from "@/lib/redis/invalidate";
import {
  DEFAULT_SETTINGS,
  type MemberIdentity,
  type NotificationSettings,
  type ProfileSettings,
  type RestaurantSettingsData,
  type WorkspaceSettings,
} from "./shared";

/**
 * Restaurant Settings — tenant-scoped, restaurant-relevant only.
 *
 * Everything is resolved from the caller's own restaurant (never a
 * client-supplied id) and stored in `restaurant_settings`. The platform
 * `platform_settings` singleton is Super Admin only and is never referenced.
 *
 * Shared types/defaults live in `./shared` — a "use server" module may only
 * export async functions, so the client imports them from there.
 */

const PAGE = "Settings";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

export async function getRestaurantSettings(): Promise<RestaurantSettingsData> {
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return DEFAULT_SETTINGS;

  const loader = async (): Promise<RestaurantSettingsData> => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("restaurant_settings")
      .select("profile, workspace, notifications")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    return {
      profile: { ...DEFAULT_SETTINGS.profile, ...((data?.profile as object) ?? {}) },
      workspace: { ...DEFAULT_SETTINGS.workspace, ...((data?.workspace as object) ?? {}) },
      notifications: { ...DEFAULT_SETTINGS.notifications, ...((data?.notifications as object) ?? {}) },
    };
  };

  return engine.cached({
    restaurantId,
    resource: "settings",
    ttl: RD_TTL.settings,
    load: loader,
  });
}

export async function getMemberIdentity(): Promise<MemberIdentity | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const selector = [user.email ? `email.eq.${user.email}` : null, user.phone ? `mobile.eq.${user.phone}` : null]
    .filter(Boolean)
    .join(",");
  if (!selector) return null;

  const { data } = await supabase
    .from("restaurant_admin_users")
    .select("full_name, email, mobile, role, restaurant_id")
    .or(selector)
    .maybeSingle();
  if (!data) return null;

  return {
    full_name: (data.full_name as string) || "",
    email: (data.email as string) || user.email || "",
    mobile: (data.mobile as string) || "",
    role: (data.role as string) || "member",
    restaurant_id: (data.restaurant_id as string) || null,
  };
}

type Section = "profile" | "workspace" | "notifications";

export async function saveSettingsSection(
  section: Section,
  value: ProfileSettings | WorkspaceSettings | NotificationSettings
): Promise<void> {
  await requirePageEdit(PAGE);
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) throw new Error("Your restaurant could not be resolved.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("restaurant_settings")
    .upsert({ restaurant_id: restaurantId, [section]: value }, { onConflict: "restaurant_id" });
  if (error) throw new Error(error.message);
  void invalidateTenantResource(restaurantId, "settings");
}
