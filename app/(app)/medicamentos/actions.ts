"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { medicationInput } from "@/lib/schemas/medication";
import { saveMedication } from "@/lib/medications/save";
import { resolveTreatment } from "@/lib/treatments/resolve";
import { z } from "zod";
import { ensureUpcomingEvents } from "@/lib/schedule/ensure";

export type FormState = { error?: string };

const blank = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === "" ? undefined : v);

export async function createMedication(_: FormState, form: FormData): Promise<FormState> {
  const parsed = medicationInput.safeParse({
    name: form.get("name"),
    strength: blank(form.get("strength")),
    form: blank(form.get("form")),
    quantity: blank(form.get("quantity")),
    dose_amount: form.get("dose_amount"),
    dose_unit: form.get("dose_unit"),
    times: Array.from(new Set(form.getAll("times").map(String).filter(Boolean))).sort(),
    duration_days: blank(form.get("duration_days")),
    instructions: blank(form.get("instructions")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const src = form.get("source") === "voice" ? "voice" : "manual";
  const tr = await resolveTreatment(supabase, user.id, form, src);
  if (tr.error) return { error: tr.error };
  const err = await saveMedication(supabase, user.id, profile?.timezone ?? "America/Lima", d, tr.id);
  if (err) return { error: err };

  await ensureUpcomingEvents(supabase, user.id);
  revalidatePath("/hoy");
  redirect("/hoy");
}

export async function createMedications(_: FormState, form: FormData): Promise<FormState> {
  if (form.get("reviewed") !== "on") return { error: "Marca que revisaste los datos antes de guardar" };
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("payload")));
  } catch {
    return { error: "Datos inválidos" };
  }
  const parsed = z.array(medicationInput).min(1).max(20).safeParse(
    (raw as Record<string, unknown>[]).map((m) => ({
      ...m,
      strength: m.strength || undefined,
      form: m.form || undefined,
      quantity: m.quantity === "" ? undefined : m.quantity,
      duration_days: m.duration_days === "" ? undefined : m.duration_days,
      instructions: m.instructions || undefined,
    })),
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const tr = await resolveTreatment(supabase, user.id, form, "camera", String(form.get("doctor") ?? "").slice(0, 100) || null);
  if (tr.error) return { error: tr.error };
  for (const d of parsed.data) {
    const err = await saveMedication(supabase, user.id, profile?.timezone ?? "America/Lima", d, tr.id);
    if (err) return { error: `${d.name}: ${err}` };
  }
  await ensureUpcomingEvents(supabase, user.id);
  revalidatePath("/hoy");
  redirect("/hoy");
}

export async function setMedicationActive(id: string, active: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("medications").update({ is_active: active }).eq("id", id);
  if (!active) {
    await supabase.from("dose_events").delete().eq("medication_id", id).eq("status", "pending").gt("scheduled_at", new Date().toISOString());
  }
  revalidatePath("/medicamentos");
  revalidatePath("/hoy");
}

export async function deleteMedication(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("medications").delete().eq("id", id);
  revalidatePath("/medicamentos");
  revalidatePath("/hoy");
}

const editInput = z.object({
  name: z.string().trim().min(1, "Escribe el nombre del medicamento").max(120),
  strength: z.string().trim().max(40).optional(),
  form: z.string().trim().max(40).optional(),
  quantity: z.coerce.number().int().min(0).max(10000).optional(),
  dose_amount: z.coerce.number().positive("Indica la dosis").max(1000),
  dose_unit: z.string().trim().min(1).max(30),
  times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1, "Agrega al menos un horario").max(12),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  instructions: z.string().trim().max(500).optional(),
});

export async function updateMedication(id: string, _: FormState, form: FormData): Promise<FormState> {
  const parsed = editInput.safeParse({
    name: form.get("name"),
    strength: blank(form.get("strength")),
    form: blank(form.get("form")),
    quantity: blank(form.get("quantity")),
    dose_amount: form.get("dose_amount"),
    dose_unit: form.get("dose_unit"),
    times: Array.from(new Set(form.getAll("times").map(String).filter(Boolean))).sort(),
    end_date: blank(form.get("end_date")),
    instructions: blank(form.get("instructions")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const { supabase, user } = await requireUser();

  const tr = await resolveTreatment(supabase, user.id, form, "manual");
  if (tr.error) return { error: tr.error };
  const { error } = await supabase.from("medications").update({
    treatment_id: tr.id,
    name: d.name, strength: d.strength ?? null, form: d.form ?? null, quantity_dispensed: d.quantity ?? null,
    instructions: d.instructions ?? null, end_date: d.end_date ?? null,
  }).eq("id", id);
  if (error) return { error: "No se pudo guardar los cambios" };

  const { data: sch } = await supabase.from("schedules").select("id, timezone").eq("medication_id", id).limit(1);
  if (sch?.length) {
    await supabase.from("schedules").update({ times_local: d.times, dose_amount: d.dose_amount, dose_unit: d.dose_unit }).eq("id", sch[0].id);
  } else {
    const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
    await supabase.from("schedules").insert({
      user_id: user.id, medication_id: id, times_local: d.times, dose_amount: d.dose_amount, dose_unit: d.dose_unit,
      timezone: profile?.timezone ?? "America/Lima",
    });
  }
  // Las tomas futuras pendientes se regeneran con los nuevos horarios (las ya registradas no se tocan)
  await supabase.from("dose_events").delete().eq("medication_id", id).eq("status", "pending").gt("scheduled_at", new Date().toISOString());
  await ensureUpcomingEvents(supabase, user.id);
  revalidatePath("/", "layout");
  redirect("/medicamentos");
}

export async function renameTreatment(id: string, name: string) {
  const { supabase } = await requireUser();
  const n = name.trim().slice(0, 80);
  if (!n) return;
  await supabase.from("treatments").update({ name: n }).eq("id", id);
  revalidatePath("/", "layout");
}

/** Elimina el tratamiento y todos sus medicamentos (con sus tomas). */
export async function deleteTreatment(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("medications").delete().eq("treatment_id", id);
  await supabase.from("treatments").delete().eq("id", id);
  revalidatePath("/", "layout");
}
