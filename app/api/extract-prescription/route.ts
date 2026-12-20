import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractPrescription, llmConfigured, toDrafts } from "@/lib/llm/extract";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 3_500_000; // Vercel Hobby limita el cuerpo a 4.5 MB
const DAILY_LIMIT = 20;
const MIMES = ["image/jpeg", "image/png", "image/webp"];

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!llmConfigured()) {
    return NextResponse.json({ error: "La lectura automática no está configurada. Usa el registro manual." }, { status: 503 });
  }

  const file = (await req.formData().catch(() => null))?.get("image");
  if (!(file instanceof File) || !MIMES.includes(file.type) || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Imagen no válida (JPG/PNG/WebP, máx. 3 MB)" }, { status: 400 });
  }

  const since = new Date(Date.now() - 86400e3).toISOString();
  const { count } = await supabase.from("extraction_usage").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    return NextResponse.json({ error: "Llegaste al límite diario de lecturas. Intenta mañana o usa el registro manual." }, { status: 429 });
  }
  await supabase.from("extraction_usage").insert({ user_id: user.id });

  try {
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await extractPrescription(base64, file.type);
    const drafts = result.is_prescription ? toDrafts(result) : [];
    return NextResponse.json({ is_prescription: result.is_prescription, warnings: result.warnings, drafts, diagnosis: result.diagnosis, doctor: result.doctor_name });
  } catch (e) {
    console.error("extract-prescription:", e);
    return NextResponse.json({ error: "No pudimos leer la receta. Intenta con otra foto o usa el registro manual." }, { status: 502 });
  }
}
