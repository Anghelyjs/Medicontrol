import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCronAuthorized } from "@/lib/cron-auth";
import { sendPush } from "@/lib/push/send";
import { formatTime } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Lo invoca pg_cron (Supabase) cada minuto. */
export async function POST(req: Request) {
  return handle(req);
}
export async function GET(req: Request) {
  return handle(req);
}

async function handle(req: Request) {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const admin = createAdminClient();

  const { data: due, error } = await admin.rpc("claim_due_events", { max_rows: 200 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await admin.rpc("mark_missed_events");
  if (!due?.length) return NextResponse.json({ sent: 0 });

  const userIds = [...new Set(due.map((d: { user_id: string }) => d.user_id))];
  const medIds = [...new Set(due.map((d: { medication_id: string }) => d.medication_id))];
  const [{ data: subs }, { data: meds }, { data: profiles }] = await Promise.all([
    admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", userIds).is("disabled_at", null),
    admin.from("medications").select("id, name, strength").in("id", medIds),
    admin.from("profiles").select("id, timezone").in("id", userIds),
  ]);

  let sent = 0;
  let failed = 0;
  for (const ev of due) {
    const med = meds?.find((m) => m.id === ev.medication_id);
    const tz = profiles?.find((p) => p.id === ev.user_id)?.timezone ?? "America/Lima";
    const mine = subs?.filter((s) => s.user_id === ev.user_id) ?? [];
    const payload = {
      title: "💊 Ya casi es hora",
      body: `${[med?.name, med?.strength].filter(Boolean).join(" ")} a las ${formatTime(ev.scheduled_at, tz)}`,
      eventId: ev.id,
      url: "/hoy",
    };
    const results = await Promise.all(mine.map((s) => sendPush(s, payload).then((r) => ({ s, r }))));
    for (const { s, r } of results) {
      if (r === "ok") {
        sent++;
        await admin.from("push_subscriptions").update({ last_success_at: new Date().toISOString() }).eq("id", s.id);
      } else {
        failed++;
        if (r === "gone") await admin.from("push_subscriptions").update({ disabled_at: new Date().toISOString() }).eq("id", s.id);
      }
    }
  }
  return NextResponse.json({ events: due.length, sent, failed });
}
