import { DateTime } from "luxon";

export type ScheduleInput = {
  id: string;
  user_id: string;
  medication_id: string;
  times_local: string[]; // "HH:mm" o "HH:mm:ss"
  timezone: string; // IANA
  notify_minutes_before: number;
};

export type DoseEventInsert = {
  user_id: string;
  medication_id: string;
  schedule_id: string;
  scheduled_at: string; // ISO UTC
  notify_at: string; // ISO UTC
};

/**
 * Convierte horarios locales (en la zona de la pauta) a eventos UTC dentro de
 * la ventana [from, from + horizonHours]. Respeta DST: la hora local se mantiene.
 */
export function generateDoseEvents(
  schedule: ScheduleInput,
  from: Date,
  horizonHours = 72,
  range?: { startDate?: string | null; endDate?: string | null },
): DoseEventInsert[] {
  const start = DateTime.fromJSDate(from, { zone: schedule.timezone });
  if (!start.isValid) return [];
  const end = start.plus({ hours: horizonHours });
  const out: DoseEventInsert[] = [];

  for (let day = start.startOf("day"); day <= end; day = day.plus({ days: 1 })) {
    const dayStr = day.toISODate()!;
    if (range?.startDate && dayStr < range.startDate) continue;
    if (range?.endDate && dayStr > range.endDate) continue;
    for (const t of schedule.times_local) {
      const [h, m] = t.split(":").map(Number);
      const dt = day.set({ hour: h, minute: m, second: 0, millisecond: 0 });
      if (!dt.isValid || dt < start || dt > end) continue;
      const scheduled = dt.toUTC();
      out.push({
        user_id: schedule.user_id,
        medication_id: schedule.medication_id,
        schedule_id: schedule.id,
        scheduled_at: scheduled.toISO()!,
        notify_at: scheduled.minus({ minutes: schedule.notify_minutes_before }).toISO()!,
      });
    }
  }
  return out;
}

export function isValidTimeZone(tz: string): boolean {
  return DateTime.local().setZone(tz).isValid;
}
