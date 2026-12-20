import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCronAuthorized } from "@/lib/cron-auth";
import { ensureUpcomingEvents } from "@/lib/schedule/ensure";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron (plan Hobby: 1 vez al día, ver vercel.json). Mantiene la ventana de 72 h de tomas. */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const count = await ensureUpcomingEvents(createAdminClient(), undefined, 96);
  return NextResponse.json({ generated: count });
}
