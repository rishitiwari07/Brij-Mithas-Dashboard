"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { ALL_PAGES } from "@/lib/page-access";
import type {
  TeamMember,
  NewTeamMemberPayload,
  PermissionLevel,
} from "@/types/items";

const VALID_LEVELS = new Set<PermissionLevel>(["none", "view", "edit", "manager"]);

function normalizePermissions(
  raw: Record<string, PermissionLevel> | undefined
): Record<string, PermissionLevel> {
  const out: Record<string, PermissionLevel> = {};
  for (const page of ALL_PAGES) {
    const candidate = raw?.[page];
    out[page] = candidate && VALID_LEVELS.has(candidate) ? candidate : "none";
  }
  return out;
}

function normalizeMobile(raw: string | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function normalizeEmail(raw: string | null | undefined): string | null {
  const cleaned = String(raw ?? "").trim().toLowerCase();
  return cleaned || null;
}

function mapWriteError(error: { code?: string; message?: string }): Error {
  const msg = error.message ?? "";
  if (msg.includes("At least one team member must remain.")) {
    return new Error("At least one team member must remain.");
  }
  if (msg.includes("At least one manager must remain.")) {
    return new Error("At least one manager must remain.");
  }
  if (error.code === "23505" || msg.toLowerCase().includes("duplicate key")) {
    if (msg.toLowerCase().includes("email")) {
      return new Error("A team member with this email already exists.");
    }
    return new Error("A team member with this mobile number already exists.");
  }
  if (error.code === "42501") {
    return new Error("Only a manager can change team access.");
  }
  return new Error(msg || "Could not save team member.");
}

async function provisionMemberAuthUser(
  member: Pick<TeamMember, "id" | "full_name" | "email">
): Promise<string | null> {
  try {
    const svc = createServiceRoleClient();
    const authEmail = member.email || `rd.${member.id}@auth.brijmithas.internal`;
    const { data: created, error: createErr } = await svc.auth.admin.createUser({
      email: authEmail,
      email_confirm: true,
      user_metadata: { name: member.full_name },
      app_metadata: { rd_member_id: member.id },
    });
    if (created?.user?.id) {
      await svc
        .from("restaurant_admin_users")
        .update({ auth_user_id: created.user.id, updated_at: new Date().toISOString() })
        .eq("id", member.id);
      return created.user.id;
    }
    if (createErr && (createErr.status === 422 || createErr.code === "email_exists")) {
      const { data: link } = await svc.auth.admin.generateLink({
        type: "magiclink",
        email: authEmail,
      });
      const existingId = link?.user?.id ?? null;
      if (existingId) {
        await svc.auth.admin.updateUserById(existingId, {
          app_metadata: { ...(link?.user?.app_metadata ?? {}), rd_member_id: member.id },
        });
        await svc
          .from("restaurant_admin_users")
          .update({ auth_user_id: existingId, updated_at: new Date().toISOString() })
          .eq("id", member.id);
        return existingId;
      }
    }
  } catch (err) {
    console.warn("[role-access] non-fatal auth user sync failed:", err);
  }
  return null;
}

/**
 * Only a manager may change the team list — a member holding `manager` on any
 * page is an administrator (see `lib/access.ts`). Nothing here is the real
 * gate: `restaurant_admin_users` RLS plus the `protect_restaurant_admin_users`
 * trigger enforce the same rules in the database, so a direct API call cannot
 * go around this.
 */
async function requireManager() {
  const supabase = await createClient();
  const [{ data: level, error: levelErr }, { data: perms }, { data: restaurantId }] =
    await Promise.all([
      supabase.rpc("current_member_level"),
      supabase.rpc("current_member_permissions"),
      supabase.rpc("current_restaurant_id"),
    ]);

  if (levelErr) {
    throw new Error("Could not verify your access level. Please try again.");
  }
  const hasRoleMgr =
    (perms as Record<string, string> | null)?.["Role & Access"] === "manager";
  if (level !== "admin" && !hasRoleMgr) {
    throw new Error("Only a manager can change team access.");
  }
  if (typeof restaurantId !== "string" || !restaurantId) {
    throw new Error("Your restaurant could not be resolved.");
  }

  return { supabase, restaurantId };
}

export async function getTeamMembers(): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("restaurant_admin_users")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data as TeamMember[];
}

export async function createTeamMember(
  member: NewTeamMemberPayload
): Promise<TeamMember> {
  const { supabase, restaurantId } = await requireManager();
  const fullName = member.full_name.trim();
  const mobile = normalizeMobile(member.mobile);
  const email = normalizeEmail(member.email);
  const notes = member.notes?.trim() || null;

  if (!fullName) throw new Error("Full name is required.");
  if (!/^\d{10}$/.test(mobile)) {
    throw new Error("Enter a valid 10-digit mobile number.");
  }

  const { data: existingMobile } = await supabase
    .from("restaurant_admin_users")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("mobile", mobile)
    .eq("status", "active")
    .maybeSingle();
  if (existingMobile) {
    throw new Error("A team member with this mobile number already exists.");
  }

  if (email) {
    const { data: existingEmail } = await supabase
      .from("restaurant_admin_users")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .ilike("email", email)
      .eq("status", "active")
      .maybeSingle();
    if (existingEmail) {
      throw new Error("A team member with this email already exists.");
    }
  }

  const { data, error } = await supabase
    .from("restaurant_admin_users")
    .insert({
      restaurant_id: restaurantId,
      full_name: fullName,
      mobile,
      email,
      notes,
      permissions: normalizePermissions(member.permissions),
      status: "active",
    })
    .select()
    .single();

  if (error) throw mapWriteError(error);

  const createdMember = data as TeamMember;
  await provisionMemberAuthUser(createdMember);
  revalidatePath("/role-access");
  return createdMember;
}

export async function updateTeamMember(
  id: string,
  updates: Partial<NewTeamMemberPayload>
): Promise<TeamMember> {
  const { supabase, restaurantId } = await requireManager();
  const { data: existing } = await supabase
    .from("restaurant_admin_users")
    .select("id, email, full_name")
    .eq("id", id)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!existing) {
    throw new Error("Team member not found.");
  }

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.full_name !== undefined) {
    const fullName = updates.full_name.trim();
    if (!fullName) throw new Error("Full name is required.");
    patch.full_name = fullName;
  }
  if (updates.mobile !== undefined) {
    const mobile = normalizeMobile(updates.mobile);
    if (!/^\d{10}$/.test(mobile)) {
      throw new Error("Enter a valid 10-digit mobile number.");
    }
    patch.mobile = mobile;
  }
  if ("email" in updates) {
    patch.email = normalizeEmail(updates.email);
  }
  if ("notes" in updates) {
    patch.notes = updates.notes?.trim() || null;
  }
  if (updates.permissions !== undefined) {
    patch.permissions = normalizePermissions(updates.permissions);
  }

  const { data, error } = await supabase
    .from("restaurant_admin_users")
    .update(patch)
    .eq("id", id)
    .eq("restaurant_id", restaurantId)
    .select()
    .single();

  if (error) throw mapWriteError(error);

  const updatedMember = data as TeamMember;
  if ("email" in updates && updatedMember.email !== existing.email) {
    await provisionMemberAuthUser(updatedMember);
  }
  revalidatePath("/role-access");
  revalidatePath("/", "layout");
  return updatedMember;
}

export async function deleteTeamMember(id: string): Promise<void> {
  const { supabase, restaurantId } = await requireManager();
  const { data: existing } = await supabase
    .from("restaurant_admin_users")
    .select("id, email, auth_user_id")
    .eq("id", id)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  const { error } = await supabase
    .from("restaurant_admin_users")
    .delete()
    .eq("id", id)
    .eq("restaurant_id", restaurantId);
  if (error) throw mapWriteError(error);

  const oldUid = (existing as { auth_user_id?: string | null; email?: string | null } | null)?.auth_user_id;
  if (oldUid && !existing?.email) {
    try {
      const svc = createServiceRoleClient();
      const { data: authUser } = await svc.auth.admin.getUserById(oldUid);
      if (authUser?.user?.email?.endsWith("@auth.brijmithas.internal")) {
        await svc.auth.admin.deleteUser(oldUid);
      }
    } catch {
      // Non-fatal: deleted roster row already revokes all dashboard/RLS access.
    }
  }
  revalidatePath("/role-access");
  revalidatePath("/", "layout");
}
