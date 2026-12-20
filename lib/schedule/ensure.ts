import type { SupabaseClient } from "@supabase/supabase-js";
import { generateDoseEvents, type ScheduleInput } from "./generate";

type MedRange = { start_date: string; end_date: string | null; is_active: boolean };
type Row = ScheduleInput & { medications: MedRange | null };

/** Inserta las tomas de las próximas `horizonHours` (idempotente por unique(schedule_id, scheduled_at)). */
export async function ensureUpcomingEvents(supabase: SupabaseClient, userId?: string, horizonHours = 72) {
  let q = supabase
    .from("schedules")
    .select("id, user_id, medication_id, times_local, timezone, notify_minutes_before, medications(start_date, end_date, is_active)");
  if (userId) q = q.eq("user_id", userId);
  const { data } = await q;
  const now = new Date();
  const rows: ReturnType<typeof generateDoseEvents> = [];
  for (const s of (data ?? []) as unknown as Row[]) {
    if (!s.medications?.is_active) continue;
    rows.push(
      ...generateDoseEvents(s, now, horizonHours, {
        startDate: s.medications.start_date,
        endDate: s.medications.end_date,
      }),
    );
  }
  if (!rows.length) return 0;
  await supabase.from("dose_events").upsert(rows, { onConflict: "schedule_id,scheduled_at", ignoreDuplicates: true });
  return rows.length;
}
