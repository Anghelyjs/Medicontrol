import "server-only";
import { fetchLeaflet, findMedication, leafletUrl } from "./cima";
import { fetchFdaLabel } from "./openfda";
import { cleanDrugName } from "./clean";
import { resolveIngredients, type Ingredient } from "./resolve";
import { summarizeLeaflet, type DrugSummary } from "./summarize";

export type DrugItem = {
  ingredient: string;
  data: DrugSummary & { medicamento_referencia?: string };
  source: { name: string; url?: string | null };
};
export type LookupResult = { items: DrugItem[]; interpreted: string[] | null };

const CIMA = "CIMA – AEMPS (España)";
const FDA = "openFDA / DailyMed (EE. UU.)";

async function fromCima(nameEs: string): Promise<DrugItem | null> {
  const med = await findMedication(nameEs);
  if (!med) return null;
  const leaf = await fetchLeaflet(med.nregistro);
  if (!leaf.antes && !leaf.uso) return null;
  const data = await summarizeLeaflet(leaf);
  return { ingredient: nameEs, data: { ...data, medicamento_referencia: med.nombre }, source: { name: CIMA, url: leafletUrl(med) } };
}

async function fromFda(nameEn: string): Promise<DrugItem | null> {
  const label = await fetchFdaLabel(nameEn);
  if (!label) return null;
  const data = await summarizeLeaflet(label.sections);
  return { ingredient: nameEn, data: { ...data, medicamento_referencia: label.reference }, source: { name: FDA, url: label.url } };
}

async function byIngredient(i: Ingredient): Promise<DrugItem | null> {
  const a = await fromCima(i.es).catch(() => null);
  if (a) return { ...a, ingredient: i.es };
  if (i.en) {
    const b = await fromFda(i.en).catch(() => null);
    if (b) return { ...b, ingredient: i.es };
  }
  return null;
}

/** 1) CIMA con el nombre tal cual. 2) Si no hay: la IA identifica el principio activo y se VERIFICA en CIMA u openFDA. */
export async function lookupDrug(rawName: string): Promise<LookupResult | null> {
  const name = cleanDrugName(rawName); // "Paracetamol 500 mg MK" → "paracetamol"
  const direct = await fromCima(name).catch(() => null);
  if (direct) return { items: [direct], interpreted: null };

  const ingredients = await resolveIngredients(name);
  if (!ingredients.length) return null;
  const found = (await Promise.all(ingredients.map(byIngredient))).filter((x): x is DrugItem => x !== null);
  if (!found.length) return null;
  return { items: found, interpreted: ingredients.map((i) => i.es) };
}
