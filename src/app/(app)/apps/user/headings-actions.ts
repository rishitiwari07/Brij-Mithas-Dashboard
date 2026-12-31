"use server";

import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const TABLE = "home_headings";

export interface HomeHeading {
  id: string;
  section_key: string;
  heading: string;
  created_at: string;
  updated_at: string;
}

export async function getHomeHeadingsAction(): Promise<{
  ok: boolean;
  headings?: HomeHeading[];
  error?: string;
}> {
  await requirePageLevel("User App", "view");
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from(TABLE)
      .select("*")
      .order("section_key", { ascending: true });
    return { ok: true, headings: (data ?? []) as HomeHeading[] };
  } catch {
    return { ok: false, error: "Failed to load headings." };
  }
}

export async function saveHomeHeadingAction(
  id: string,
  heading: string
): Promise<{ ok: boolean; heading?: HomeHeading; error?: string }> {
  await requirePageEdit("User App");

  const trimmed = heading.trim();
  if (!trimmed) {
    return { ok: false, error: "Heading cannot be empty." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from(TABLE)
      .update({
        heading: trimmed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error || !data) {
      return { ok: false, error: "Failed to save heading." };
    }

    return { ok: true, heading: data as HomeHeading };
  } catch {
    return { ok: false, error: "Failed to save heading." };
  }
}
