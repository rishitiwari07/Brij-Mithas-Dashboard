"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * The platform support contact shown in the Restaurant Dashboard header
 * (Call / WhatsApp / Email), owned by Super Admin → Settings → Support contact.
 *
 * Read through the narrow `platform_contact()` projection, never the
 * `platform_settings` table itself: that table also holds console-only fields
 * (locks, demo mode, retention) that must not reach a restaurant session.
 *
 * An empty value means "hide that action" — the header renders nothing rather
 * than a dead tel:/mailto: link. The shape is always returned so the UI needs
 * no placeholder state.
 */
export interface PlatformContact {
  platformName: string;
  email: string;
  phone: string;
  whatsapp: string;
}

const EMPTY: PlatformContact = { platformName: "", email: "", phone: "", whatsapp: "" };

export async function getPlatformContact(): Promise<PlatformContact> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("platform_contact");
    if (error) return EMPTY;
    const row = data as {
      platform_name?: string | null;
      support_email?: string | null;
      support_phone?: string | null;
      support_whatsapp?: string | null;
    } | null;
    return {
      platformName: row?.platform_name ?? "",
      email: row?.support_email ?? "",
      phone: row?.support_phone ?? "",
      whatsapp: row?.support_whatsapp ?? "",
    };
  } catch {
    return EMPTY;
  }
}
