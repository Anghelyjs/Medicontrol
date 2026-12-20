"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidTimeZone } from "@/lib/schedule/generate";

export async function updateProfile(form: FormData) {
  const { supabase, user } = await requireUser();
  const tz = String(form.get("timezone") ?? "");
  if (!isValidTimeZone(tz)) return;
  await supabase.from("profiles").update({ timezone: tz, full_name: String(form.get("full_name") ?? "").slice(0, 100) }).eq("id", user.id);
  // Las pautas futuras siguen la nueva zona
  await supabase.from("schedules").update({ timezone: tz }).eq("user_id", user.id);
  await supabase.from("dose_events").delete().eq("user_id", user.id).eq("status", "pending").gt("scheduled_at", new Date().toISOString());
  revalidatePath("/", "layout");
}

export async function deleteAccount() {
  const { supabase, user } = await requireUser();
  const admin = createAdminClient();
  await admin.auth.admin.deleteUser(user.id); // cascada: perfil, medicamentos, pautas, tomas, suscripciones
  await supabase.auth.signOut();
  redirect("/login");
}
