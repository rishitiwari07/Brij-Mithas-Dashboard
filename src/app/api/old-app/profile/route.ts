import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export async function GET() {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from("rider_profile_picture")
      .select("image_url")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("[RIDER PROFILE] query failed", error);
      return NextResponse.json({ imageUrl: null });
    }

    return NextResponse.json({
      imageUrl: (data as { image_url: string } | null)?.image_url ?? null,
    });
  } catch (e) {
    console.error("[RIDER PROFILE] unexpected error", e);
    return NextResponse.json({ imageUrl: null });
  }
}
