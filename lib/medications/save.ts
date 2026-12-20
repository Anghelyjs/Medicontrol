import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MedicationInput } from "@/lib/schemas/medication";

const ymd = (d: Date, tz: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: tz }).format(d);

export async function saveMedication(supabase: SupabaseClient, userId: string, tz: string, d: MedicationInput, treatmentId: string | null = null) {
  const start = new Date();
  const endDate = d.duration_days ? ymd(new Date(start.getTime() + (d.duration_days - 1) * 86400e3), tz) : null;
  const { data: med, error } = await supabase
    .from("medications")
    .insert({
      user_id: userId,
      treatment_id: treatmentId,
      name: d.name,
      strength: d.strength ?? null,
      form: d.form ?? null,
      quantity_dispensed: d.quantity ?? null,
      quantity_remaining: d.quantity ?? null,
      instructions: d.instructions ?? null,
      start_date: ymd(start, tz),
      end_date: endDate,
    })
    .select("id")
    .single();
  if (error || !med) return "No se pudo guardar el medicamento";
  const { error: sErr } = await supabase.from("schedules").insert({
    user_id: userId,
    medication_id: med.id,
    times_local: d.times,
    dose_amount: d.dose_amount,
    dose_unit: d.dose_unit,
    timezone: tz,
  });
  if (sErr) {
    await supabase.from("medications").delete().eq("id", med.id);
    return "No se pudo guardar el horario";
  }
  return null;
}
