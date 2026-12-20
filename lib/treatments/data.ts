import type { SupabaseClient } from "@supabase/supabase-js";
import { dayOf, treatmentProgress, statsForDay, dayState, type PlanMed, type Progress, type DayState } from "./plan";
import { NEUTRAL, PALETTE, type Color } from "./colors";

export type MedRow = {
  id: string; name: string; strength: string | null; form: string | null; instructions: string | null;
  is_active: boolean; start_date: string; end_date: string | null; created_at: string; treatment_id: string | null;
  times: string[]; dose_amount: number | null; dose_unit: string | null; tz: string;
};
export type EventRow = { id: string; medication_id: string; schedule_id: string | null; scheduled_at: string; status: string };
export type TreatmentView = {
  id: string | null; // null = medicamentos sin tratamiento
  name: string; doctor_name: string | null; color: Color;
  meds: MedRow[]; progress: Progress; paused: boolean;
  next: { event: EventRow; med: MedRow } | null; overdue: number;
};
export type Overview = { treatments: TreatmentView[]; meds: MedRow[]; events: EventRow[]; today: string; tz: string };

export async function loadOverview(supabase: SupabaseClient, tz: string, now = new Date()): Promise<Overview> {
  const [{ data: tr }, { data: md }, { data: ev }] = await Promise.all([
    supabase.from("treatments").select("id, name, doctor_name, created_at").order("created_at", { ascending: true }),
    supabase.from("medications").select("id, name, strength, form, instructions, is_active, start_date, end_date, created_at, treatment_id, schedules(times_local, dose_amount, dose_unit, timezone)"),
    supabase.from("dose_events").select("id, medication_id, schedule_id, scheduled_at, status")
      .gte("scheduled_at", new Date(now.getTime() - 150 * 86400e3).toISOString())
      .lte("scheduled_at", new Date(now.getTime() + 6 * 86400e3).toISOString())
      .order("scheduled_at").limit(5000),
  ]);

  const meds: MedRow[] = (md ?? []).map((m) => {
    const s = (m.schedules as unknown as { times_local: string[]; dose_amount: number | null; dose_unit: string | null; timezone: string }[])?.[0];
    return { ...(m as Omit<MedRow, "times" | "dose_amount" | "dose_unit" | "tz">), times: s?.times_local ?? [], dose_amount: s?.dose_amount ?? null, dose_unit: s?.dose_unit ?? null, tz: s?.timezone ?? tz };
  });
  const events = (ev ?? []) as EventRow[];
  const today = dayOf(now.toISOString(), tz);
  const toPlan = (m: MedRow): PlanMed => ({ id: m.id, treatment_id: m.treatment_id, start_date: m.start_date, end_date: m.end_date, created_at: m.created_at, is_active: m.is_active, times: m.times, tz });

  const build = (id: string | null, name: string, doctor: string | null, color: Color): TreatmentView | null => {
    const mine = meds.filter((m) => (m.treatment_id ?? null) === id);
    if (!mine.length && id === null) return null;
    const ids = new Set(mine.map((m) => m.id));
    const mineEv = events.filter((e) => ids.has(e.medication_id));
    const pending = mineEv.filter((e) => e.status === "pending");
    const nextEv = pending.find((e) => new Date(e.scheduled_at) >= now);
    return {
      id, name, doctor_name: doctor, color, meds: mine,
      progress: treatmentProgress(mine.map(toPlan), events, today, tz),
      paused: mine.length > 0 && mine.every((m) => !m.is_active),
      next: nextEv ? { event: nextEv, med: mine.find((m) => m.id === nextEv.medication_id)! } : null,
      overdue: pending.filter((e) => new Date(e.scheduled_at) < now).length,
    };
  };

  const views = (tr ?? []).map((t, i) => build(t.id, t.name, t.doctor_name, PALETTE[i % PALETTE.length])!);
  const loose = build(null, "Otros medicamentos", null, NEUTRAL);
  // En curso primero (los terminados al final)
  const ordered = [...views].sort((a, b) => Number(a.progress.completed) - Number(b.progress.completed));
  return { treatments: loose ? [...ordered, loose] : ordered, meds, events, today, tz };
}

/** Estado por día y tratamiento, para el calendario y la tira semanal. */
export type DayMark = { treatmentId: string | null; name: string; color: Color; state: DayState; total: number; taken: number };
export function marksForDay(o: Overview, day: string): DayMark[] {
  const out: DayMark[] = [];
  for (const t of o.treatments) {
    const plan: PlanMed[] = t.meds.map((m) => ({ id: m.id, treatment_id: m.treatment_id, start_date: m.start_date, end_date: m.end_date, created_at: m.created_at, is_active: m.is_active, times: m.times, tz: o.tz }));
    const s = statsForDay(plan, o.events, day, o.today, o.tz);
    const state = dayState(s, day, o.today);
    if (state !== "none") out.push({ treatmentId: t.id, name: t.name, color: t.color, state, total: s.total, taken: s.taken });
  }
  return out;
}

export async function listPickableTreatments(supabase: SupabaseClient, tz: string): Promise<{ id: string; name: string }[]> {
  const o = await loadOverview(supabase, tz);
  return o.treatments.filter((t) => t.id && !t.progress.completed).map((t) => ({ id: t.id!, name: t.name }));
}
