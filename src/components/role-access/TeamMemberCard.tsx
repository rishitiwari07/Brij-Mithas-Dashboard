"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Btn } from "@/components/ui/Btn";
import { Badge, StatusBadge, pretty, type Tone } from "@/components/ui/StatusBadge";
import type { TeamMember, PermissionLevel } from "@/types/items";
import { ALL_PAGES } from "./types";

const LEVEL_TONE: Record<PermissionLevel, Tone> = {
  none: "gray",
  view: "blue",
  edit: "orange",
  manager: "green",
};

function getEnabledPermissions(
  permissions: Record<string, PermissionLevel>
): { page: string; level: PermissionLevel }[] {
  // A page key can be missing on rows saved before a permission group was
  // added, so treat a missing key exactly like "none" instead of rendering
  // an "undefined" badge.
  return ALL_PAGES.filter((p) => {
    const level = permissions[p];
    return level !== undefined && level !== "none";
  }).map((p) => ({
    page: p,
    level: permissions[p],
  }));
}

/**
 * One team member, presented the way Super Admin's Users & Admins page
 * presents a platform admin: avatar, name, status, contact lines, the two
 * things you can do to them, and the enabled-page badges.
 */
export default function TeamMemberCard({
  member,
  onManageAccess,
  onDelete,
}: {
  member: TeamMember;
  /** Absent when the viewer may not manage access (not a manager). */
  onManageAccess?: (member: TeamMember) => void;
  onDelete?: (member: TeamMember) => void;
}) {
  const enabledPerms = getEnabledPermissions(member.permissions);
  // Manager on any page == admin: can add, edit and remove members.
  const isManager = enabledPerms.some(({ level }) => level === "manager");

  return (
    <div className="neo-card rounded-3xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar name={member.full_name || member.email || member.mobile} size="md" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-[14px] font-bold text-ink">
                {member.full_name}
              </h3>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={member.status} dot />
              {isManager && <Badge tone="green">Manager</Badge>}
            </div>
            {member.mobile && (
              <p className="mt-1.5 text-[12px] text-muted">{member.mobile}</p>
            )}
            {member.email && (
              <p className="truncate text-[11.5px] text-muted">{member.email}</p>
            )}
          </div>
        </div>

        {(onManageAccess || onDelete) && (
          <div className="flex shrink-0 items-center gap-1.5">
            {onManageAccess && (
              <Btn size="sm" variant="outline" icon={Pencil} onClick={() => onManageAccess(member)}>
                Manage Access
              </Btn>
            )}
            {onDelete && (
              <Btn
                size="sm"
                variant="outline"
                icon={Trash2}
                className="text-danger"
                onClick={() => onDelete(member)}
                aria-label={`Remove ${member.full_name}`}
              />
            )}
          </div>
        )}
      </div>

      {member.notes && (
        <p className="mt-3 text-[11.5px] text-muted italic">{member.notes}</p>
      )}

      {enabledPerms.length === 0 ? (
        <p className="mt-3 text-[12px] text-muted italic">No page access assigned</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {enabledPerms.map(({ page, level }) => (
            <Badge key={page} tone={LEVEL_TONE[level]}>
              {page}: {pretty(level)}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
