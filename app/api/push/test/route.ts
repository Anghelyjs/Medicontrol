import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendPush } from "@/lib/push/send";

export const runtime = "nodejs";

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: subs } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").is("disabled_at", null);
  if (!subs?.length) return NextResponse.json({ error: "Sin suscripciones" }, { status: 404 });
  const results = await Promise.all(subs.map((s) => sendPush(s, { title: "Medicontrol", body: "Las notificaciones funcionan ✅", url: "/hoy" })));
  return NextResponse.json({ results }, { status: results.includes("ok") ? 200 : 502 });
}
