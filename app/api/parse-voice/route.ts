import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseVoice, type VoiceDraft } from "@/lib/voice/parser";
import { llmConfigured, parseVoiceWithLlm } from "@/lib/llm/extract";
import { defaultTimes } from "@/lib/schedule/defaults";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 300) : "";
  if (!text) return NextResponse.json({ error: "No escuché nada. Intenta de nuevo." }, { status: 400 });

  const r = parseVoice(text);
  if (r.intent === "log_dose" || r.intent === "skip_dose") {
    return NextResponse.json({ error: "Eso suena a registrar una toma. Hazlo desde la pantalla «Hoy»." }, { status: 422 });
  }
  if (r.intent === "register" && r.confidence >= 0.7) {
    return NextResponse.json({ draft: r.draft, ambiguities: r.ambiguities, source: "parser" });
  }

  // Respaldo con IA (usa lo que el parser pudo sacar como base)
  if (llmConfigured()) {
    try {
      const l = await parseVoiceWithLlm(text);
      if (l.name) {
        const times = l.times.length ? l.times : defaultTimes(l.per_day, l.interval_hours);
        const draft: VoiceDraft = {
          name: l.name, strength: l.strength ?? "", dose_amount: l.dose_amount ?? 1, dose_unit: l.dose_unit ?? "tableta",
          per_day: l.per_day, interval_hours: l.interval_hours, times,
        };
        const ambiguities = [...l.ambiguities];
        if (!l.times.length) ambiguities.push("No dijiste las horas: te sugerimos unas. Ajústalas a tu gusto.");
        return NextResponse.json({ draft, ambiguities, source: "llm" });
      }
    } catch (e) {
      console.error("parse-voice llm:", e);
    }
  }
  if (r.intent === "register") return NextResponse.json({ draft: r.draft, ambiguities: r.ambiguities, source: "parser" });
  return NextResponse.json({ error: "No entendí. Di por ejemplo: «Ibuprofeno tres veces al día a las 6 am, 2 pm y 9 pm»." }, { status: 422 });
}
