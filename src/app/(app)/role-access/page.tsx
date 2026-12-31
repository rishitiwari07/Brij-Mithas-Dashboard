"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Plus, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Btn } from "@/components/ui/Btn";
import { ConfirmDialog } from "@/components/ui/Modal";
import { SkeletonPage } from "@/components/ui/States";
import TeamMemberCard from "@/components/role-access/TeamMemberCard";
import AddTeamMemberModal from "@/components/role-access/AddTeamMemberModal";
import { createClient } from "@/lib/supabase/client";
import { isAdminLevel } from "@/lib/access";
import {
  createTeamMember,
  updateTeamMember,
  deleteTeamMember,
} from "./actions";
import type { TeamMember, NewTeamMemberPayload } from "@/types/items";

/** Messages raised by the database or server actions, shown as-is. */
const KNOWN_ERRORS = [
  "At least one team member must remain.",
  "At least one manager must remain.",
  "Only a manager can change team access.",
  "A team member with this mobile number already exists.",
  "A team member with this email already exists.",
  "Full name is required.",
  "Enter a valid 10-digit mobile number.",
  "Team member not found.",
  "Your restaurant could not be resolved.",
];

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return (
    KNOWN_ERRORS.find((known) => message.includes(known)) ??
    "Could not save the change. Please try again."
  );
}

/**
 * Role & Access — the Restaurant Dashboard's team-access screen, built from
 * the shared design system exactly as Super Admin's Users & Admins page is
 * (PageHeader, Btn, shared Modal, ConfirmDialog, skeleton/empty states). The
 * data flow is unchanged: `restaurant_admin_users` via the existing server
 * actions, gated by `current_member_level`.
 */
export default function RoleAccessPage() {
  const router = useRouter();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [deletingMember, setDeletingMember] = useState<TeamMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const supabase = createClient();
      const [membersResult, levelResult, permsResult] = await Promise.all([
        supabase
          .from("restaurant_admin_users")
          .select("*")
          .eq("status", "active")
          .order("created_at", { ascending: false }),
        supabase.rpc("current_member_level"),
        supabase.rpc("current_member_permissions"),
      ]);
      if (!cancelled) {
        if (membersResult.data) setMembers(membersResult.data as TeamMember[]);
        const roleAccessPerm =
          (permsResult.data as Record<string, string> | null)?.["Role & Access"];
        setCanManage(isAdminLevel(levelResult.data) || roleAccessPerm === "manager");
        setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // The banner dismisses itself 10s after a message appears (Dismiss still works).
  useEffect(() => {
    if (!error) return;
    const timeout = setTimeout(() => setError(""), 10_000);
    return () => clearTimeout(timeout);
  }, [error]);

  function handleManageAccess(member: TeamMember) {
    setModalError("");
    setEditingMember(member);
    setModalOpen(true);
  }

  function handleAddNew() {
    setModalError("");
    setEditingMember(null);
    setModalOpen(true);
  }

  async function handleSave(payload: NewTeamMemberPayload, id?: string) {
    setError("");
    setModalError("");
    try {
      if (id) {
        const updated = await updateTeamMember(id, payload);
        setMembers((prev) => prev.map((m) => (m.id === id ? updated : m)));
      } else {
        const newMember = await createTeamMember(payload);
        setMembers((prev) => [newMember, ...prev]);
      }
      setModalOpen(false);
      setEditingMember(null);
      router.refresh();
    } catch (saveError) {
      const message = describeError(saveError);
      setModalError(message);
      setError(message);
    }
  }

  function handleDelete(member: TeamMember) {
    // The database refuses this too — this only saves a round trip.
    if (members.length <= 1) {
      setError("At least one team member must remain.");
      return;
    }
    setDeletingMember(member);
  }

  async function confirmDelete() {
    const member = deletingMember;
    if (!member) return;
    setError("");
    try {
      await deleteTeamMember(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      router.refresh();
    } catch (deleteError) {
      setError(describeError(deleteError));
    }
  }

  return (
    <div>
      <PageHeader
        title="Role & Access"
        description="Assign page-level access for each team member: manager, edit, view, or no access."
        actions={
          canManage ? (
            <Btn icon={Plus} onClick={handleAddNew}>
              Add Team Member
            </Btn>
          ) : (
            <p className="max-w-[260px] text-[12px] text-muted">
              Only a manager can change team access. Ask a manager to update your
              level.
            </p>
          )
        }
      />

      {error && (
        <div className="notice mb-4 flex items-start justify-between gap-3 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          <span>{error}</span>
          <button
            onClick={() => setError("")}
            className="shrink-0 text-[11px] font-bold uppercase tracking-wide"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <SkeletonPage />
      ) : members.length === 0 ? (
        <div className="neo-2 flex flex-col items-center justify-center rounded-3xl border border-line bg-surface py-20 text-center">
          <div className="tint-brand mb-4 flex h-14 w-14 items-center justify-center">
            <ShieldCheck size={24} />
          </div>
          <h3 className="text-[15px] font-bold text-ink">No team members yet</h3>
          <p className="mt-1 max-w-[320px] text-[13px] text-muted">
            Add your first team member to start assigning page-level access.
          </p>
          {canManage && (
            <Btn icon={Plus} className="mt-5" onClick={handleAddNew}>
              Add Team Member
            </Btn>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {members.map((member) => (
            <TeamMemberCard
              key={member.id}
              member={member}
              onManageAccess={canManage ? handleManageAccess : undefined}
              onDelete={canManage ? handleDelete : undefined}
            />
          ))}
        </div>
      )}

      <AddTeamMemberModal
        key={editingMember?.id || "new"}
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingMember(null);
          setModalError("");
        }}
        onSave={handleSave}
        editingMember={editingMember}
        saveError={modalError}
      />

      <ConfirmDialog
        open={deletingMember !== null}
        onClose={() => setDeletingMember(null)}
        title="Remove team member?"
        message={`${deletingMember?.full_name ?? "This member"} (${
          deletingMember?.email || deletingMember?.mobile || "no contact"
        }) will lose all access to this restaurant.`}
        confirmLabel="Remove member"
        danger
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
