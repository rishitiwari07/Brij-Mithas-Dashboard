"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Check,
  Copy,
  MapPin,
  Pencil,
  RefreshCw,
  UserRound,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { Btn } from "@/components/ui/Btn";
import { Field, TextareaField } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { usePageAccess, usePagePermissions } from "@/components/PermissionsProvider";
import { firstAccessibleHref } from "@/lib/page-access";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getProfileView, saveProfileAction } from "./actions";
import {
  NOT_PROVIDED,
  effectiveProfile,
  roleLabel,
  statusLabel,
  validateProfileDraft,
  EMPTY_DRAFT,
  type ProfileDraft,
  type RestaurantProfileView,
} from "./shared";

/**
 * `/profile` — the signed-in restaurant's own profile.
 *
 * Everything on this screen comes from the caller's own records: the
 * onboarding-captured tenant row (`restaurant_profile()`), the editable
 * `restaurant_settings.profile` blob and the member's own
 * `restaurant_admin_users` row. There is no restaurant id in the URL and no
 * field that accepts one, so one restaurant can never open another's profile.
 *
 * Editing is limited to the five fields the Settings permission model already
 * supports, and persists through the same `restaurant_settings` write the
 * Settings screen uses.
 */

function SkeletonCard({ lines = 4 }: { lines?: number }) {
  return (
    <Card className="p-5">
      <div className="space-y-3">
        <div className="skeleton h-4 w-40 rounded-lg" />
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i} className="skeleton h-3.5 w-full rounded-lg" />
        ))}
      </div>
    </Card>
  );
}

function ReadRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  const text = (value ?? "").trim();
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <span className="shrink-0 text-[12.5px] font-medium text-muted">{label}</span>
      <span className="min-w-0 break-words sm:text-right">
        {text ? (
          <span className={cn("font-semibold text-ink", mono && "font-mono text-[12px]")}>
            {text}
          </span>
        ) : (
          <span className="text-muted">{NOT_PROVIDED}</span>
        )}
      </span>
    </div>
  );
}

function CodeRow({
  label,
  code,
  onCopied,
}: {
  label: string;
  code: string | null | undefined;
  onCopied: (message: string, kind: "success" | "error") => void;
}) {
  const [copied, setCopied] = useState(false);
  const value = (code ?? "").trim();

  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied("Restaurant code copied.", "success");
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      onCopied("Could not access the clipboard.", "error");
    }
  };

  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <span className="shrink-0 text-[12.5px] font-medium text-muted">{label}</span>
      <span className="min-w-0 break-words sm:text-right">
        {value ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="font-mono text-[12px] font-semibold tracking-wider text-ink">{value}</span>
            <button
              type="button"
              onClick={copy}
              title="Copy restaurant code"
              aria-label="Copy restaurant code"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-muted transition hover:bg-surface3 hover:text-ink"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </span>
        ) : (
          <span className="text-muted">{NOT_PROVIDED}</span>
        )}
      </span>
    </div>
  );
}

function EditRow({
  label,
  value,
  error,
  onChange,
  textarea,
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  textarea?: boolean;
}) {
  const shared = {
    label,
    value,
    error: error || undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  return (
    <div className="py-2">
      {textarea ? <TextareaField {...shared} rows={3} /> : <Field {...shared} />}
    </div>
  );
}

export default function RestaurantProfilePage() {
  const router = useRouter();
  const permissions = usePagePermissions();
  const { canEdit } = usePageAccess("Settings");
  const backHref = firstAccessibleHref(permissions) ?? "/login";

  const [view, setView] = useState<RestaurantProfileView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // Bumped by "Try again" — the fetch below keys off it, the same way Settings
  // retries, so no setState runs synchronously inside the effect.
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getProfileView()
      .then((next) => {
        if (cancelled) return;
        setView(next);
        setDraft(effectiveProfile(next.settings, next.restaurant));
        setLoadError("");
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : "Could not load your restaurant profile.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setLoading(true);
    setAttempt((a) => a + 1);
  };

  const cancel = () => {
    if (view) setDraft(effectiveProfile(view.settings, view.restaurant));
    setFieldErrors({});
    setNotice(null);
    setEditing(false);
  };

  const patch = (key: keyof ProfileDraft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setFieldErrors((f) => (f[key] ? { ...f, [key]: "" } : f));
  };

  const save = async () => {
    if (saving) return;
    const errors = validateProfileDraft(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setNotice({ kind: "error", text: "Fix the highlighted fields before saving." });
      return;
    }

    setSaving(true);
    setNotice(null);
    const res = await saveProfileAction(draft);
    setSaving(false);

    if (res.error) {
      setNotice({ kind: "error", text: res.error });
      return;
    }

    setView((v) =>
      v
        ? { ...v, settings: { ...v.settings, profile: { ...v.settings.profile, ...draft } } }
        : v
    );
    setEditing(false);
    setNotice({ kind: "success", text: "Profile updated successfully." });
  };

  const restaurant = view?.restaurant ?? null;
  const saved = view ? effectiveProfile(view.settings, restaurant) : EMPTY_DRAFT;
  const shown = editing ? draft : saved;
  const heading = shown.name;

  const location = [restaurant?.city, restaurant?.country]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join(", ");

  const appValue = (status: string | null | undefined, name: string | null | undefined) => {
    const label = statusLabel(status);
    const appName = (name ?? "").trim();
    return appName ? `${label ?? NOT_PROVIDED} — ${appName}` : label;
  };

  const header = (
    <PageHeader
      title="Restaurant Profile"
      description="Your restaurant's identity, contact details and account — as stored on the platform."
      actions={
        <>
          {canEdit && !editing && (
            <Btn
              variant="soft"
              icon={Pencil}
              onClick={() => {
                setEditing(true);
                setNotice(null);
              }}
            >
              Edit profile
            </Btn>
          )}
          {editing && (
            <>
              <Btn variant="ghost" icon={X} onClick={cancel} disabled={saving}>
                Cancel
              </Btn>
              <Btn icon={Check} onClick={save} loading={saving}>
                Save changes
              </Btn>
            </>
          )}
          <Btn variant="soft" icon={ArrowLeft} onClick={() => router.push(backHref)}>
            Back
          </Btn>
        </>
      }
    />
  );

  if (loading) {
    return (
      <div>
        {header}
        <div className="mb-4 grid gap-4 lg:grid-cols-2">
          <SkeletonCard lines={5} />
          <SkeletonCard lines={5} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        {header}
        <Card>
          <ErrorState
            title="Could not load your profile"
            description={loadError}
            action={
              <Btn variant="soft" icon={RefreshCw} onClick={retry}>
                Try again
              </Btn>
            }
          />
        </Card>
      </div>
    );
  }

  if (!view || !view.restaurantId) {
    return (
      <div>
        {header}
        <Card>
          <EmptyState
            icon={Building2}
            title="No restaurant linked to this account"
            description="Your sign-in is not mapped to a restaurant yet. Contact support if this looks wrong."
            action={
              <Btn variant="soft" icon={ArrowLeft} onClick={() => router.push(backHref)}>
                Back
              </Btn>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      {header}

      {notice && (
        <div
          className={cn(
            "notice mb-4 rounded-2xl px-4 py-3 text-[13px] font-medium",
            notice.kind === "success" ? "tint-green" : "tint-red"
          )}
        >
          {notice.text}
        </div>
      )}

      {/* Identity header — name, status and where the restaurant operates. */}
      <Card className="mb-4 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {heading ? (
            <Avatar name={heading} size="xl" />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brandsoft text-brand">
              <Building2 size={24} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 truncate text-[22px] font-bold tracking-tight text-ink">
                {heading || NOT_PROVIDED}
              </h2>
              {statusLabel(restaurant?.status) && (
                <span className="inline-flex shrink-0 items-center rounded-full border border-line bg-surface3 px-2.5 py-0.5 text-[11px] font-bold text-ink2">
                  {statusLabel(restaurant?.status)}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-muted">{location || NOT_PROVIDED}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Restaurant information */}
        <Card>
          <CardHeader icon={Building2} title="Restaurant information" />
          <div className="divide-y divide-line px-5 pb-5">
            {editing ? (
              <>
                <EditRow
                  label="Restaurant name"
                  value={draft.name}
                  error={fieldErrors.name}
                  onChange={(v) => patch("name", v)}
                />
                <EditRow
                  label="Contact email"
                  value={draft.contact_email}
                  error={fieldErrors.contact_email}
                  onChange={(v) => patch("contact_email", v)}
                />
                <EditRow
                  label="Contact number"
                  value={draft.contact_phone}
                  error={fieldErrors.contact_phone}
                  onChange={(v) => patch("contact_phone", v)}
                />
                <EditRow
                  label="Website"
                  value={draft.website}
                  error={fieldErrors.website}
                  onChange={(v) => patch("website", v)}
                />
              </>
            ) : (
              <>
                <ReadRow label="Restaurant name" value={saved.name} />
                <ReadRow label="Contact number" value={saved.contact_phone} />
                <ReadRow label="Contact email" value={saved.contact_email} />
                <ReadRow label="Website" value={saved.website} />
                <CodeRow
                  label="Restaurant code"
                  code={restaurant?.restaurant_code}
                  onCopied={(text, kind) => setNotice({ kind, text })}
                />
                <ReadRow label="Restaurant ID" value={view.restaurantId} mono />
              </>
            )}
          </div>
        </Card>

        {/* Owner / administrator */}
        <Card>
          <CardHeader icon={UserRound} title="Owner & administrator" />
          <div className="divide-y divide-line px-5 pb-5">
            <ReadRow label="Owner" value={restaurant?.owner} />
            <ReadRow label="Authorized administrator" value={view.member?.full_name} />
            <ReadRow label="Registered mobile" value={view.member?.mobile} />
            <ReadRow label="Email" value={view.member?.email} />
            <ReadRow label="Role" value={roleLabel(view.member?.role)} />
          </div>
        </Card>

        {/* Address & location */}
        <Card>
          <CardHeader icon={MapPin} title="Address & location" />
          <div className="divide-y divide-line px-5 pb-5">
            {editing ? (
              <EditRow
                label="Full address"
                value={draft.address}
                error={fieldErrors.address}
                onChange={(v) => patch("address", v)}
                textarea
              />
            ) : (
              <ReadRow label="Full address" value={saved.address} />
            )}
            <ReadRow label="City" value={restaurant?.city} />
            <ReadRow label="Country" value={restaurant?.country} />
          </div>
        </Card>

        {/* Business */}
        <Card>
          <CardHeader icon={Briefcase} title="Business" />
          <div className="divide-y divide-line px-5 pb-5">
            <ReadRow label="Business status" value={statusLabel(restaurant?.status)} />
            <ReadRow label="Customer app" value={appValue(restaurant?.customer_app, restaurant?.customer_app_name)} />
            <ReadRow label="Rider App" value={appValue(restaurant?.rider_app, restaurant?.rider_app_name)} />
            <ReadRow label="Database status" value={statusLabel(restaurant?.db_status)} />
            <ReadRow
              label="Onboarded"
              value={restaurant?.created_at ? fmtDateTime(restaurant.created_at) : null}
            />
          </div>
        </Card>

      </div>
    </div>
  );
}
