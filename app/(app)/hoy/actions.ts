"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

export async function setDoseStatus(eventId: string, status: "taken" | "skipped" | "pending") {
  const { supabase } = await requireUser();
  const patch =
    status === "taken"
      ? { status, taken_at: new Date().toISOString(), taken_via: "button" as const }
      : { status, taken_at: null, taken_via: null };
  await supabase.from("dose_events").update(patch).eq("id", eventId); // RLS limita a eventos propios
  revalidatePath("/hoy");
  revalidatePath("/historial");
}

export async function deleteDose(eventId: string) {
  const { supabase } = await requireUser();
  await supabase.from("dose_events").delete().eq("id", eventId);
  revalidatePath("/hoy");
  revalidatePath("/historial");
}
