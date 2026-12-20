import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { transcribeAudio } from "@/lib/llm/extract";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 1_500_000;
const MIMES = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/aac"];

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: "La transcripción no está configurada. Escribe la frase." }, { status: 503 });
  }
  const file = (await req.formData().catch(() => null))?.get("audio");
  const mime = file instanceof File ? file.type.split(";")[0] : "";
  if (!(file instanceof File) || !MIMES.includes(mime) || file.size > MAX_BYTES || file.size < 500) {
    return NextResponse.json({ error: "Audio no válido" }, { status: 400 });
  }
  try {
    const text = await transcribeAudio(Buffer.from(await file.arrayBuffer()).toString("base64"), mime);
    if (!text) return NextResponse.json({ error: "No te escuché. Intenta de nuevo." }, { status: 422 });
    return NextResponse.json({ text: text.slice(0, 300) });
  } catch (e) {
    console.error("transcribe:", e);
    return NextResponse.json({ error: "No se pudo transcribir. Escribe la frase." }, { status: 502 });
  }
}
