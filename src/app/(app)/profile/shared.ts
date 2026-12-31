/**
 * Shared shapes and helpers for the Restaurant Profile page (`/profile`).
 *
 * A `"use server"` module may only export async functions, so the types, the
 * label maps and the pure client/server validator live here — the page imports
 * them from `./shared` exactly the way Settings does.
 */

import type { MemberIdentity, RestaurantSettingsData } from "../settings/shared";

/** The caller's own `public.restaurants` row, as narrowed by `restaurant_profile()`. */
export interface RestaurantRecord {
  id: string;
  restaurant_code: string;
  name: string;
  owner: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  status: string;
  db_status: string;
  customer_app: string;
  rider_app: string;
  customer_app_name: string | null;
  rider_app_name: string | null;
  website_domain: string | null;
  website_url: string | null;
  created_at: string;
}

/**
 * The five fields the existing Settings permission model already lets a member
 * edit. They persist to `restaurant_settings.profile` — the same record the
 * Settings screen writes — so there is one write path for one data set.
 */
export interface ProfileDraft {
  name: string;
  contact_email: string;
  contact_phone: string;
  website: string;
  address: string;
}

/** Everything `/profile` renders, in one server-action round trip. */
export interface RestaurantProfileView {
  /** The caller's restaurant id, resolved server-side from the session. */
  restaurantId: string | null;
  /** The onboarding-captured tenant row, or null when the member has none. */
  restaurant: RestaurantRecord | null;
  /** `restaurant_settings` — the editable profile/workspace/notifications record. */
  settings: RestaurantSettingsData;
  /** The signed-in member's own `restaurant_admin_users` row. */
  member: MemberIdentity | null;
}

export const EMPTY_DRAFT: ProfileDraft = {
  name: "",
  contact_email: "",
  contact_phone: "",
  website: "",
  address: "",
};

const LIMITS = {
  name: 120,
  email: 200,
  phone: 20,
  website: 300,
  address: 500,
} as const;

/**
 * Validates the editable profile fields. Runs in the browser for instant
 * feedback and again inside `saveProfileAction` — the server never trusts the
 * client's copy.
 */
export function validateProfileDraft(d: ProfileDraft): Record<string, string> {
  const errors: Record<string, string> = {};

  if (d.name.length > LIMITS.name) {
    errors.name = `Restaurant name must be ${LIMITS.name} characters or fewer.`;
  }

  if (d.contact_email.length > LIMITS.email) {
    errors.contact_email = `Email must be ${LIMITS.email} characters or fewer.`;
  } else if (d.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact_email)) {
    errors.contact_email = "Enter a valid email address.";
  }

  const digits = d.contact_phone.replace(/\D/g, "");
  if (d.contact_phone.length > LIMITS.phone) {
    errors.contact_phone = `Phone must be ${LIMITS.phone} characters or fewer.`;
  } else if (d.contact_phone && (digits.length < 7 || digits.length > 15)) {
    errors.contact_phone = "Enter a valid phone number.";
  }

  if (d.website.length > LIMITS.website) {
    errors.website = `Website must be ${LIMITS.website} characters or fewer.`;
  } else if (d.website && (d.website.includes(" ") || !d.website.includes("."))) {
    errors.website = "Enter a valid website URL.";
  }

  if (d.address.length > LIMITS.address) {
    errors.address = `Address must be ${LIMITS.address} characters or fewer.`;
  }

  return errors;
}

/** Raw stored statuses are lower-case slugs; show a human label when we know one. */
export function statusLabel(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const known: Record<string, string> = {
    trial: "Trial",
    active: "Active",
    past_due: "Past due",
    suspended: "Suspended",
    cancelled: "Cancelled",
    none: "Not enabled",
    draft: "Draft",
    provisioning: "Provisioning",
    live: "Live",
    failed: "Failed",
  };
  return known[raw] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function roleLabel(role: string | null | undefined): string | null {
  if (role === "admin") return "Administrator";
  if (role === "member") return "Team member";
  return role?.trim() || null;
}

/** `Not provided` for a genuinely missing optional value — never a stand-in. */
export const NOT_PROVIDED = "Not provided";

/**
 * What the profile page shows for the editable fields.
 *
 * `restaurant_settings.profile` is what a member can change; the onboarding row
 * on `restaurants` is the value captured at launch and still there when nobody
 * has edited the profile yet. The edited value wins, the onboarding value fills
 * in, and an empty string is treated as "never set" so a blank setting can not
 * erase a real restaurant name.
 */
export function effectiveProfile(
  settings: RestaurantSettingsData,
  restaurant: RestaurantRecord | null
): ProfileDraft {
  const p = settings.profile;
  const clean = (v: string | null | undefined) => (v ?? "").trim();
  return {
    name: clean(p.name) || clean(restaurant?.name),
    contact_email: clean(p.contact_email) || clean(restaurant?.email),
    contact_phone: clean(p.contact_phone) || clean(restaurant?.phone),
    website: clean(p.website) || clean(restaurant?.website_url),
    address: clean(p.address),
  };
}
