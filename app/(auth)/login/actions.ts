"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isValidTimeZone } from "@/lib/schedule/generate";

export type AuthState = { error?: string; info?: string };

const credentials = z.object({
  email: z.string().trim().email("Correo no válido"),
  password: z.string().min(10, "La contraseña debe tener al menos 10 caracteres"),
});

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Correo o contraseña incorrectos (¿confirmaste tu correo?)" };
  redirect("/hoy");
}

export async function signup(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (form.get("consent") !== "on") {
    return { error: "Debes aceptar el tratamiento de tus datos de salud para continuar" };
  }
  const tzRaw = String(form.get("timezone") ?? "");
  const timezone = isValidTimeZone(tzRaw) ? tzRaw : "America/Lima";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      data: {
        full_name: String(form.get("full_name") ?? "").slice(0, 100),
        timezone,
        consent: "true",
        consent_version: "2026-12-v1",
      },
    },
  });
  if (error) return { error: error.message };
  if (!data.session) {
    return { info: "Te enviamos un correo para confirmar tu cuenta. Luego inicia sesión." };
  }
  redirect("/hoy");
}
