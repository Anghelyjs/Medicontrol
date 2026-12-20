import "server-only";
import { extractionResult, type ExtractionResult, type MedicationDraft } from "@/lib/schemas/extraction";
import { defaultTimes } from "@/lib/schedule/defaults";

const PROMPT = `Eres un asistente que transcribe recetas médicas (en español) desde una foto.
Reglas estrictas:
- Extrae SOLO lo que se ve escrito. Si algo no es legible o no aparece, usa value null y confidence baja. NUNCA inventes.
- Si la imagen no es una receta o lista de medicamentos, devuelve is_prescription=false y medications=[].
- Interpreta abreviaturas: "c/8h"/"cada 8 horas" → interval_hours 8 y per_day 3; "TID"/"3 veces al día" → per_day 3; "VO" = vía oral; "tab" = tableta.
- "times" solo si la receta indica horas concretas (formato 24h "HH:mm"); si no, null.
- "diagnosis": diagnóstico o motivo de la consulta SOLO si está escrito en la receta (ej. "faringitis aguda", "otitis media"); si no, null.
- confidence es un número de 0 a 1 por cada campo.
Responde SOLO con JSON con esta forma (cada campo es {"value": ..., "confidence": 0-1}):
{"is_prescription": true, "doctor_name": null, "diagnosis": null, "warnings": ["texto"],
 "medications": [{"name":{},"strength":{},"form":{},"quantity":{},"dose_amount":{},"dose_unit":{},"per_day":{},"interval_hours":{},"times":{},"duration_days":{},"instructions":{}}]}
"quantity" = cantidad total entregada (ej. 30 tabletas → 30). "strength" ej. "400 mg". "dose_unit" ej. "tableta".`;

function parseJson(text: string): unknown {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e < s) throw new Error("La IA no devolvió JSON");
  return JSON.parse(text.slice(s, e + 1));
}

async function callAnthropic(prompt: string, img?: { base64: string; mime: string }): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
      max_tokens: 2000,
      messages: [
        {
          role: "user",
          content: [
            ...(img ? [{ type: "image", source: { type: "base64", media_type: img.mime, data: img.base64 } }] : []),
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const j = await res.json();
  return j.content?.map((c: { text?: string }) => c.text ?? "").join("") ?? "";
}

async function callGemini(prompt: string, img?: { base64: string; mime: string }): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [...(img ? [{ inline_data: { mime_type: img.mime, data: img.base64 } }] : []), { text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const j = await res.json();
  return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}

export function llmConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);
}

export async function extractPrescription(base64: string, mime: string): Promise<ExtractionResult> {
  const call = process.env.ANTHROPIC_API_KEY ? callAnthropic : callGemini;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return extractionResult.parse(parseJson(await call(PROMPT, { base64, mime })));
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

const LOW = 0.75;

/** Convierte la extracción en borradores editables y marca lo dudoso. */
export function toDrafts(r: ExtractionResult): MedicationDraft[] {
  return r.medications
    .filter((m) => m.name.value)
    .map((m) => {
      const low: string[] = [];
      const get = <T,>(key: string, f: { value: T | null; confidence: number }) => {
        if (f.value === null || f.confidence < LOW) low.push(key);
        return f.value;
      };
      const name = get("name", m.name);
      const strength = get("strength", m.strength);
      const quantity = get("quantity", m.quantity);
      const dose = get("dose_amount", m.dose_amount);
      const unit = get("dose_unit", m.dose_unit);
      const explicit = m.times.value?.length && m.times.confidence >= LOW ? m.times.value : null;
      if (!explicit) low.push("times"); // inferidos: siempre a confirmar
      const times = (explicit ?? defaultTimes(m.per_day.value, m.interval_hours.value)).map((t) => t.padStart(5, "0"));
      return {
        name: name ?? "",
        strength: strength ?? "",
        form: m.form.value ?? "",
        quantity: quantity != null ? String(quantity) : "",
        dose_amount: dose != null ? String(dose) : "1",
        dose_unit: unit ?? m.form.value ?? "tableta",
        times,
        duration_days: m.duration_days.value != null ? String(m.duration_days.value) : "",
        instructions: m.instructions.value ?? "",
        low,
      };
    });
}

const VOICE_PROMPT = `El usuario dictó por voz, en español, un medicamento y su pauta. Convierte la frase a JSON.
No inventes datos: si algo no se dijo, usa null. Horas en formato 24h "HH:mm". Si una hora no tiene am/pm y no es claro, igual dale tu mejor lectura y agrega una nota en "ambiguities".
Responde SOLO con JSON: {"name": string|null, "strength": string|null, "dose_amount": number|null, "dose_unit": string|null, "per_day": number|null, "interval_hours": number|null, "times": string[], "ambiguities": string[]}
Frase: `;

export type VoiceLlm = {
  name: string | null; strength: string | null; dose_amount: number | null; dose_unit: string | null;
  per_day: number | null; interval_hours: number | null; times: string[]; ambiguities: string[];
};

/** Respaldo cuando el parser determinista no entendió la frase. */
export async function parseVoiceWithLlm(text: string): Promise<VoiceLlm> {
  const call = process.env.ANTHROPIC_API_KEY ? callAnthropic : callGemini;
  const j = parseJson(await call(VOICE_PROMPT + JSON.stringify(text.slice(0, 300)))) as Partial<VoiceLlm>;
  const times = (Array.isArray(j.times) ? j.times : []).filter((t) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(t))).map((t) => String(t).padStart(5, "0"));
  return {
    name: typeof j.name === "string" ? j.name : null,
    strength: typeof j.strength === "string" ? j.strength : null,
    dose_amount: typeof j.dose_amount === "number" ? j.dose_amount : null,
    dose_unit: typeof j.dose_unit === "string" ? j.dose_unit : null,
    per_day: typeof j.per_day === "number" ? j.per_day : null,
    interval_hours: typeof j.interval_hours === "number" ? j.interval_hours : null,
    times,
    ambiguities: Array.isArray(j.ambiguities) ? j.ambiguities.map(String).slice(0, 5) : [],
  };
}

/** Transcripción de audio (solo Gemini). Devuelve texto plano en español. */
export async function transcribeAudio(base64: string, mime: string): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [
        { inline_data: { mime_type: mime, data: base64 } },
        { text: "Transcribe COMPLETO y textual lo que se dice, en español, sin omitir nada: nombres de medicamentos, cantidades y todas las horas. Responde solo con la transcripción, sin comentarios. Si no hay voz, responde vacío." },
      ] }],
      generationConfig: { temperature: 0 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const j = await res.json();
  return (j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "").trim();
}

/** Llamada de texto genérica al proveedor configurado. */
export async function callLlmText(prompt: string): Promise<string> {
  return process.env.ANTHROPIC_API_KEY ? callAnthropic(prompt) : callGemini(prompt);
}
export { parseJson };
