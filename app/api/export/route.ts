import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const [profile, medications, schedules, doses] = await Promise.all([
    supabase.from("profiles").select("*").single(),
    supabase.from("medications").select("*"),
    supabase.from("schedules").select("*"),
    supabase.from("dose_events").select("*").order("scheduled_at"),
  ]);
  return new NextResponse(
    JSON.stringify({ exported_at: new Date().toISOString(), profile: profile.data, medications: medications.data, schedules: schedules.data, dose_events: doses.data }, null, 2),
    { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="medicontrol-datos.json"' } },
  );
}
