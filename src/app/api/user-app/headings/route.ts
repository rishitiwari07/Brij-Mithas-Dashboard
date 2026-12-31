import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export async function GET() {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from("home_headings")
      .select("section_key, heading")
      .order("section_key", { ascending: true });

    if (error || !data) {
      return NextResponse.json([]);
    }

    return NextResponse.json(
      data.map((row) => ({
        sectionKey: row.section_key,
        heading: row.heading,
      }))
    );
  } catch {
    return NextResponse.json([]);
  }
}
