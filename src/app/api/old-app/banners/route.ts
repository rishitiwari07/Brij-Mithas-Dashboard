import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export async function GET() {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from("rider_login_banners")
      .select("id, image_url, display_order, updated_at")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error || !data) {
      console.error("[RIDER BANNERS] query failed", error);
      return NextResponse.json({ banners: [] });
    }

    const banners = data.map((row) => ({
      id: row.id,
      imageUrl: row.image_url,
      displayOrder: row.display_order,
      updatedAt: row.updated_at,
    }));

    return NextResponse.json({ banners });
  } catch (e) {
    console.error("[RIDER BANNERS] unexpected error", e);
    return NextResponse.json({ banners: [] });
  }
}
