import "server-only";
import { callLlmText, parseJson } from "@/lib/llm/extract";

export type Ingredient = { es: string; en: string };

const PROMPT = `Eres un farmacéutico en Perú. Dado el nombre de un medicamento tal como se vende en farmacias peruanas (marca comercial, genérico de laboratorio local como MK, Genfar, Medifarma, o nombre genérico), indica su(s) PRINCIPIO(S) ACTIVO(S) con la denominación común internacional en español y en inglés.
REGLAS: si no reconoces el nombre con certeza, devuelve ingredients vacío. No adivines ni inventes. Máximo 3 principios activos (los más relevantes clínicamente; omite vitaminas y excipientes salvo que sean el activo principal).
Responde SOLO con JSON: {"ingredients":[{"es":"naproxeno","en":"naproxen"}]}
Nombre: `;

export function sanitizeIngredients(raw: unknown): Ingredient[] {
  const list = (raw as { ingredients?: unknown })?.ingredients;
  if (!Array.isArray(list)) return [];
  return list
    .map((i) => ({ es: String((i as Ingredient)?.es ?? "").trim().slice(0, 60), en: String((i as Ingredient)?.en ?? "").trim().slice(0, 60) }))
    .filter((i) => i.es.length >= 3 && /^[\p{L} \-]+$/u.test(i.es) && (!i.en || /^[\p{L} \-]+$/u.test(i.en)))
    .slice(0, 3);
}

export async function resolveIngredients(name: string): Promise<Ingredient[]> {
  try {
    return sanitizeIngredients(parseJson(await callLlmText(PROMPT + JSON.stringify(name.slice(0, 80)))));
  } catch {
    return [];
  }
}
