"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { parseVoice } from "@/lib/voice/parser";
import { pickEvent, rankMedications } from "@/lib/voice/match";

export type VoiceDoseResult =
  | { ok: true; message: string; eventId: string; extra: boolean }
  | { ok: false; message: string; candidates?: { id: string; name: string }[] };

export async function logDoseByVoice(text: string, medicationId?: string, forceIntent?: "log_dose" | "skip_dose"): Promise<VoiceDoseResult> {
  const { supabase, user } = await requireUser();
  const parsed = parseVoice(String(text).slice(0, 300));
  const intent = forceIntent ?? (parsed.intent === "log_dose" || parsed.intent === "skip_dose" ? parsed.intent : null);
  if (!intent) return { ok: false, message: "No entendí. Di por ejemplo: «ya tomé el ibuprofeno»." };
  const query = "query" in parsed ? parsed.query : "";

  const { data: meds } = await supabase.from("medications").select("id, name, strength").eq("is_active", true);
  if (!meds?.length) return { ok: false, message: "Aún no tienes medicamentos registrados." };

  const now = new Date();
  const { data: events } = await supabase
    .from("dose_events")
    .select("id, medication_id, scheduled_at, status")
    .gte("scheduled_at", new Date(now.getTime() - 3 * 3600e3).toISOString())
    .lte("scheduled_at", new Date(now.getTime() + 90 * 60e3).toISOString());

  let med = meds.find((m) => m.id === medicationId);
  if (!med) {
    if (!query) {
      // "ya tomé mi pastilla": si solo hay una toma cercana pendiente, es esa
      const near = (events ?? []).filter((e) => e.status === "pending" || e.status === "missed");
      const ids = [...new Set(near.map((e) => e.medication_id))];
      if (ids.length === 1) med = meds.find((m) => m.id === ids[0]);
      else return { ok: false, message: "¿Cuál medicamento?", candidates: meds.map((m) => ({ id: m.id, name: m.name })) };
    } else {
      const ranked = rankMedications(query, meds);
      if (!ranked.length) return { ok: false, message: `No encontré «${query}» entre tus medicamentos. Elige uno:`, candidates: meds.map((m) => ({ id: m.id, name: m.name })) };
      if (ranked.length > 1 && ranked[0].score - ranked[1].score < 0.15) {
        return { ok: false, message: "Encontré varios. ¿Cuál?", candidates: ranked.map((r) => ({ id: r.med.id, name: r.med.name })) };
      }
      med = ranked[0].med;
    }
  }
  if (!med) return { ok: false, message: "No pude identificar el medicamento." };

  const ev = pickEvent(events ?? [], med.id, now);
  const status = intent === "skip_dose" ? "skipped" : "taken";
  const label = [med.name, med.strength].filter(Boolean).join(" ");

  if (ev) {
    await supabase.from("dose_events").update({
      status, taken_at: status === "taken" ? now.toISOString() : null, taken_via: status === "taken" ? "voice" : null,
    }).eq("id", ev.id);
    revalidatePath("/hoy"); revalidatePath("/historial");
    return { ok: true, eventId: ev.id, extra: false, message: status === "taken" ? `Registré tu toma de ${label}.` : `Marqué como omitida la toma de ${label}.` };
  }
  if (status === "skipped") return { ok: false, message: `No hay una toma de ${label} cercana para omitir.` };

  const { data: extra } = await supabase.from("dose_events").insert({
    user_id: user.id, medication_id: med.id, schedule_id: null,
    scheduled_at: now.toISOString(), notify_at: now.toISOString(), notified_at: now.toISOString(),
    status: "taken", taken_at: now.toISOString(), taken_via: "voice",
  }).select("id").single();
  if (!extra) return { ok: false, message: "No se pudo registrar la toma." };
  revalidatePath("/hoy"); revalidatePath("/historial");
  return { ok: true, eventId: extra.id, extra: true, message: `No había una toma programada ahora; registré una toma extra de ${label}.` };
}

export async function undoVoiceDose(eventId: string, extra: boolean) {
  const { supabase } = await requireUser();
  if (extra) await supabase.from("dose_events").delete().eq("id", eventId).is("schedule_id", null);
  else await supabase.from("dose_events").update({ status: "pending", taken_at: null, taken_via: null }).eq("id", eventId);
  revalidatePath("/hoy"); revalidatePath("/historial");
}
