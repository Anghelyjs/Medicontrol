import "server-only";
import { callLlmText, parseJson } from "@/lib/llm/extract";
import { z } from "zod";

export const drugSummary = z.object({
  uso: z.string().catch(""),
  contraindicaciones: z.array(z.string()).catch([]),
  efectos_comunes: z.array(z.string()).catch([]),
  efectos_graves: z.array(z.string()).catch([]),
  interacciones: z.array(z.string()).catch([]),
});
export type DrugSummary = z.infer<typeof drugSummary>;

const PROMPT = `Eres un asistente que resume prospectos de medicamentos para pacientes, en español claro y sencillo.
REGLAS: usa EXCLUSIVAMENTE el texto del prospecto que se da abajo (puede estar en inglés: tradúcelo al español). No añadas datos de tu memoria. Si algo no aparece en el texto, deja la lista vacía o la cadena vacía. No des dosis ni consejos personales.
Responde SOLO con JSON:
{"uso": "para qué se usa (1-2 frases)",
 "contraindicaciones": ["cuándo NO debe tomarse (máx. 8, frases cortas)"],
 "efectos_comunes": ["efectos secundarios frecuentes (máx. 8)"],
 "efectos_graves": ["señales de alarma: cuándo dejar de tomarlo y buscar ayuda médica (máx. 6)"],
 "interacciones": ["medicamentos o sustancias con las que interactúa (máx. 8)"]}

PROSPECTO
[Para qué se utiliza]
`;

export async function summarizeLeaflet(l: { uso: string; antes: string; efectos: string }): Promise<DrugSummary> {
  const prompt = `${PROMPT}${l.uso}\n\n[Antes de tomar: contraindicaciones, advertencias, interacciones]\n${l.antes}\n\n[Efectos adversos]\n${l.efectos}`;
  let last: unknown;
  for (let i = 0; i < 2; i++) {
    try {
      return drugSummary.parse(parseJson(await callLlmText(prompt)));
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
