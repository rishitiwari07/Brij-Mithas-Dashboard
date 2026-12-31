import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

const EMPTY = { online: [], offline: [] };

function toBanner(row: {
  id: string;
  image_url: string;
  display_order: number;
  banner_type: string;
  updated_at: string;
}) {
  return {
    id: row.id,
    imageUrl: row.image_url,
    displayOrder: row.display_order,
    bannerType: row.banner_type,
    updatedAt: row.updated_at,
  };
}

export async function GET() {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from("rider_home_banners")
      .select("id, image_url, display_order, banner_type, updated_at")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error || !data) {
      console.error("[RIDER HOME BANNERS] query failed", error);
      return NextResponse.json(EMPTY);
    }

    const byType = (type: string) =>
      data
        .filter((row) => row.banner_type === type)
        .map(toBanner)
        .sort((a, b) => a.displayOrder - b.displayOrder);

    return NextResponse.json({
      online: byType("online"),
      offline: byType("offline"),
    });
  } catch (e) {
    console.error("[RIDER HOME BANNERS] unexpected error", e);
    return NextResponse.json(EMPTY);
  }
}
