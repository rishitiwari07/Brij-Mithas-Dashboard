import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export async function GET() {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from("menu_categories")
      .select("id, name, name_hi, image_url, banner_object_key, sort_order, is_active, updated_at")
      .order("sort_order", { ascending: true });

    if (error || !data) {
      return NextResponse.json({ categories: [] });
    }

    const categories = data.map((row) => ({
      id: row.id,
      name: row.name,
      nameHi: row.name_hi,
      imageUrl: row.image_url,
      sortOrder: row.sort_order,
      isActive: row.is_active,
      updatedAt: row.updated_at,
    }));

    return NextResponse.json({ categories });
  } catch {
    return NextResponse.json({ categories: [] });
  }
}
