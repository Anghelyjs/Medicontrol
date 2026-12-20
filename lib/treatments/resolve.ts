import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lee los campos del selector de tratamiento y devuelve el id (creándolo si es nuevo). */
export async function resolveTreatment(
  supabase: SupabaseClient, userId: string, form: FormData, source: "camera" | "voice" | "manual", doctor?: string | null,
): Promise<{ id: string | null; error?: string }> {
  const sel = String(form.get("treatment_id") ?? "new");
  if (sel === "") return { id: null };
  if (UUID.test(sel)) {
    const { data } = await supabase.from("treatments").select("id").eq("id", sel).maybeSingle(); // RLS: solo propios
    return data ? { id: data.id } : { id: null, error: "El tratamiento elegido no existe" };
  }
  const name = String(form.get("treatment_name") ?? "").trim().slice(0, 80) || "Tratamiento";
  const { data, error } = await supabase.from("treatments").insert({ user_id: userId, name, source, doctor_name: doctor ?? null }).select("id").single();
  return error || !data ? { id: null, error: "No se pudo crear el tratamiento" } : { id: data.id };
}
