/**
 * Access helpers shared by every gate.
 *
 * The allowlist is `public.restaurant_admin_users` (matched on the member's email or
 * mobile — the same identifiers the OTP login uses), not the old `public.staff`
 * table. The database owns that decision:
 *
 *   * `public.member_level(email, phone)`  → 'none' | 'member' | 'admin'
 *   * `public.current_member_level()`      → same, for the signed-in caller
 *   * `public.is_staff()`                  → what every data-table RLS policy calls
 *
 * A member whose page permissions include `manager` on **any** page is an
 * administrator (see `components/role-access/types.ts`). These helpers only
 * translate the database's answer into UI behaviour — they are not the gate.
 */
export type MemberLevel = "admin" | "member" | "none";

/** Signed-in users who may use the dashboard at all. */
export function canEnterDashboard(level: string | null | undefined): boolean {
  return level === "admin" || level === "member";
}

/** Members who may add, edit and remove other members. */
export function isAdminLevel(level: string | null | undefined): boolean {
  return level === "admin";
}
