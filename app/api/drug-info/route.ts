import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { lookupDrug, type LookupResult } from "@/lib/drug-info/lookup";
import { llmConfigured } from "@/lib/llm/extract";
import { strip } from "@/lib/voice/normalize";

export const runtime = "nodejs";
export const maxDuration = 60;

const TTL_DAYS = 60;

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const name = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (name.length < 2) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  const key = "v2:" + strip(name.toLowerCase()).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

  const { data: cached } = await supabase.from("drug_info_cache").select("payload, fetched_at, expires_at").eq("query_key", key).maybeSingle();
  if (cached && new Date(cached.expires_at) > new Date()) {
    return NextResponse.json({ status: "ok", ...(cached.payload as LookupResult), fetched_at: cached.fetched_at, cached: true });
  }

  if (!llmConfigured()) {
    return NextResponse.json({ status: "unavailable", message: "El resumen automático no está configurado." }, { status: 503 });
  }

  try {
    const result = await lookupDrug(name);
    if (!result) return NextResponse.json({ status: "not_found" });
    const now = new Date();
    try {
      await createAdminClient().from("drug_info_cache").upsert({
        query_key: key, payload: result, source_name: [...new Set(result.items.map((i) => i.source.name))].join(" + "),
        source_url: result.items[0].source.url ?? null,
        fetched_at: now.toISOString(), expires_at: new Date(now.getTime() + TTL_DAYS * 86400e3).toISOString(),
      });
    } catch (e) {
      console.error("drug-info cache:", e);
    }
    return NextResponse.json({ status: "ok", ...result, fetched_at: now.toISOString(), cached: false });
  } catch (e) {
    console.error("drug-info:", e);
    return NextResponse.json({ status: "error", message: "No se pudo obtener la información ahora. Intenta más tarde." }, { status: 502 });
  }
}
