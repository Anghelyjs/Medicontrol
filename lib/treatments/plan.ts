import { DateTime } from "luxon";

export type PlanMed = {
  id: string;
  treatment_id: string | null;
  start_date: string; // YYYY-MM-DD (en la zona del usuario)
  end_date: string | null;
  created_at: string; // ISO
  is_active: boolean;
  times: string[]; // "HH:mm[:ss]"
  tz: string;
};
export type PlanEvent = { medication_id: string; schedule_id: string | null; scheduled_at: string; status: string };
export type DayStat = { total: number; taken: number };
export type DayState = "none" | "done" | "partial" | "missed" | "today" | "scheduled";

export const dayOf = (iso: string, tz: string) => DateTime.fromISO(iso, { zone: tz }).toISODate()!;
const diffDays = (a: string, b: string) => Math.round(DateTime.fromISO(b).diff(DateTime.fromISO(a), "days").days);

/** Tomas programadas de un medicamento en un día (respeta fechas del tratamiento y el momento en que se creó). */
export function plannedOn(med: PlanMed, day: string): number {
  if (!med.is_active || day < med.start_date || (med.end_date && day > med.end_date)) return 0;
  const created = DateTime.fromISO(med.created_at);
  let n = 0;
  for (const t of med.times) {
    const dt = DateTime.fromISO(`${day}T${t.slice(0, 5)}`, { zone: med.tz });
    if (dt.isValid && dt >= created) n++;
  }
  return n;
}

/** Totales de un día para un grupo de medicamentos. Días pasados: lo que realmente existió; hoy/futuro: lo programado. */
export function statsForDay(meds: PlanMed[], events: PlanEvent[], day: string, today: string, tz: string): DayStat {
  const ids = new Set(meds.map((m) => m.id));
  const ev = events.filter((e) => e.schedule_id && ids.has(e.medication_id) && dayOf(e.scheduled_at, tz) === day);
  const planned = meds.reduce((a, m) => a + plannedOn(m, day), 0);
  const total = day < today ? ev.length || planned : Math.max(ev.length, planned);
  return { total, taken: ev.filter((e) => e.status === "taken").length };
}

export function dayState(s: DayStat, day: string, today: string): DayState {
  if (s.total === 0) return "none";
  if (day > today) return "scheduled";
  if (day === today) return s.taken >= s.total ? "done" : "today";
  return s.taken >= s.total ? "done" : s.taken > 0 ? "partial" : "missed";
}

export type Progress = {
  start: string;
  end: string | null; // null = tratamiento continuo
  dayNumber: number; // día actual del tratamiento (1-based)
  daysTotal: number | null;
  daysLeft: number | null; // días que faltan después de hoy
  total: number;
  taken: number;
  completed: boolean;
  notStarted: boolean;
};

export function treatmentProgress(meds: PlanMed[], events: PlanEvent[], today: string, tz: string): Progress {
  const start = meds.map((m) => m.start_date).sort()[0] ?? today;
  const ends = meds.map((m) => m.end_date);
  const end = ends.length && ends.every(Boolean) ? (ends as string[]).sort().at(-1)! : null;
  const last = end ?? today;
  let total = 0;
  let taken = 0;
  let d = DateTime.fromISO(start);
  for (let i = 0; i < 400 && d.toISODate()! <= last; i++, d = d.plus({ days: 1 })) {
    const s = statsForDay(meds, events, d.toISODate()!, today, tz);
    total += s.total;
    taken += Math.min(s.taken, s.total);
  }
  const daysTotal = end ? diffDays(start, end) + 1 : null;
  const dayNumber = Math.max(1, daysTotal ? Math.min(diffDays(start, today) + 1, daysTotal) : diffDays(start, today) + 1);
  return {
    start, end, dayNumber, daysTotal,
    daysLeft: end ? Math.max(0, diffDays(today, end)) : null,
    total, taken,
    completed: end !== null && today > end,
    notStarted: today < start,
  };
}
