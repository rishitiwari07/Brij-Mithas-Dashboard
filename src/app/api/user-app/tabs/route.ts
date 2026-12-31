import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export async function GET() {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from("home_tabs")
      .select("*")
      .order("display_order", { ascending: true });

    if (error || !data) {
      return NextResponse.json([]);
    }

    return NextResponse.json(
      data.map((row) => ({
        id: row.id,
        name: row.name,
        emoji: row.emoji,
        displayOrder: row.display_order,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    );
  } catch {
    return NextResponse.json([]);
  }
}
// R-04: the former unauthenticated POST was removed — `home_tabs` has no
// INSERT policy, and an anonymous write endpoint is an anti-pattern. The GET
// (read-only public catalog of tab metadata) is preserved.

