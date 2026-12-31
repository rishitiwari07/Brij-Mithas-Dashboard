"use client";

import { useState, useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import { Btn } from "@/components/ui/Btn";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import type { TeamMember, PermissionLevel, NewTeamMemberPayload } from "@/types/items";
import {
  PERMISSION_GROUPS,
  ALL_PAGES,
  createEmptyPermissions,
  countEnabled,
} from "./types";
import PermissionGroup from "./PermissionGroup";
import PermissionLevelSelector from "./PermissionLevelSelector";

interface FormData {
  fullName: string;
  mobile: string;
  email: string;
  notes: string;
}

interface FormErrors {
  fullName?: string;
  mobile?: string;
  email?: string;
}

/**
 * Add / Edit Team Member — same flow as Super Admin's Users & Admins modal
 * (member details above a grouped page matrix with counters and "Set all to",
 * committed by one Save button), on the shared `Modal` / `Field` / `Btn`
 * surface. The matrix is the restaurant's own `restaurant_admin_users`
 * permission set; nothing about the data flow changes here.
 */
export default function AddTeamMemberModal({
  open,
  onClose,
  onSave,
  editingMember,
  saveError,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (member: NewTeamMemberPayload, id?: string) => Promise<void> | void;
  editingMember: TeamMember | null;
  saveError?: string;
}) {
  const isEditing = !!editingMember;

  const [form, setForm] = useState<FormData>(
    editingMember
      ? {
          fullName: editingMember.full_name,
          mobile: editingMember.mobile,
          email: editingMember.email || "",
          notes: editingMember.notes || "",
        }
      : { fullName: "", mobile: "", email: "", notes: "" }
  );
  const [permissions, setPermissions] = useState<Record<string, PermissionLevel>>(
    editingMember
      ? { ...createEmptyPermissions(), ...editingMember.permissions }
      : createEmptyPermissions()
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const totalEnabled = useMemo(
    () => countEnabled(permissions, ALL_PAGES),
    [permissions]
  );

  // "Set all to" must reflect what the pages actually hold: the shared level
  // when every page matches, otherwise null so no button looks selected.
  const uniformLevel = useMemo<PermissionLevel | null>(() => {
    const levels = ALL_PAGES.map((page) => permissions[page] ?? "none");
    const first = levels[0] ?? "none";
    return levels.every((level) => level === first) ? first : null;
  }, [permissions]);

  function updateField<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  function handlePermissionChange(page: string, level: PermissionLevel) {
    setPermissions((prev) => ({ ...prev, [page]: level }));
  }

  function handleSetAll(level: PermissionLevel) {
    const updated: Record<string, PermissionLevel> = {};
    ALL_PAGES.forEach((p) => {
      updated[p] = level;
    });
    setPermissions(updated);
  }

  function validate(): boolean {
    const e: FormErrors = {};
    if (!form.fullName.trim()) e.fullName = "Full name is required";
    if (!form.mobile.trim()) {
      e.mobile = "Mobile number is required";
    } else if (!/^\d{10}$/.test(form.mobile.trim())) {
      e.mobile = "Enter a valid 10-digit mobile number";
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      e.email = "Enter a valid email address";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (saving) return;
    setSubmitted(true);
    if (!validate()) return;

    const payload: NewTeamMemberPayload = {
      full_name: form.fullName.trim(),
      mobile: form.mobile.trim(),
      email: form.email.trim() || undefined,
      notes: form.notes.trim() || undefined,
      permissions: { ...permissions },
    };

    setSaving(true);
    try {
      await onSave(payload, editingMember?.id);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      size="xl"
      title={isEditing ? "Edit Team Member" : "Add Team Member"}
      description={
        isEditing
          ? "Update member details and permissions."
          : "Add a team member and choose what they can open."
      }
      footer={
        <>
          <span className="mr-auto hidden text-[12px] text-muted sm:block">
            {totalEnabled} page{totalEnabled !== 1 ? "s" : ""} will be accessible
          </span>
          <Btn variant="soft" onClick={onClose} disabled={saving}>
            Cancel
          </Btn>
          <Btn onClick={handleSubmit} loading={saving}>
            {isEditing ? "Save Changes" : "Create Member"}
          </Btn>
        </>
      }
    >
      {saveError && (
        <div className="notice mb-4 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          {saveError}
        </div>
      )}
      <section>
        <h3 className="mb-3 text-[11px] font-bold tracking-wider text-muted uppercase">
          Member Details
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Full Name"
            required
            value={form.fullName}
            onChange={(e) => updateField("fullName", e.target.value)}
            placeholder="e.g. Priya Sharma"
            error={submitted ? errors.fullName : undefined}
          />
          <Field
            label="Mobile"
            required
            type="tel"
            inputMode="numeric"
            value={form.mobile}
            onChange={(e) =>
              updateField("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))
            }
            placeholder="10-digit mobile"
            error={submitted ? errors.mobile : undefined}
          />
          <Field
            label="Email"
            description="Optional"
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            placeholder="email@example.com"
            error={submitted ? errors.email : undefined}
          />
          <Field
            label="Notes"
            description="Optional"
            value={form.notes}
            onChange={(e) => updateField("notes", e.target.value)}
            placeholder="Internal notes"
          />
        </div>
      </section>

      <section className="mt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[11px] font-bold tracking-wider text-muted uppercase">
              Page Access
            </h3>
            <p className="mt-1 text-[12px] text-muted">
              Pick a level per page. Manager includes edit and view rights, and
              can manage team access — a manager on any page is an admin.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-[11px] font-semibold whitespace-nowrap text-muted">
              Set all to:
            </span>
            <PermissionLevelSelector value={uniformLevel} onChange={handleSetAll} />
          </div>
        </div>

        <div className="mt-3 space-y-3">
          {PERMISSION_GROUPS.map((group) => (
            <PermissionGroup
              key={group.title}
              group={group}
              permissions={permissions}
              onPermissionChange={handlePermissionChange}
            />
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2 text-[12px] text-muted">
          <ShieldCheck size={13} />
          {totalEnabled} of {ALL_PAGES.length} pages enabled
        </div>
      </section>
    </Modal>
  );
}
