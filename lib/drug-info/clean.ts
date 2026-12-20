import { strip } from "@/lib/voice/normalize";

// Laboratorios y marcas de genéricos frecuentes en farmacias peruanas: se quitan del nombre para buscar por principio activo.
const LABS = [
  "mk", "genfar", "medifarma", "portugal", "hersil", "farmindustria", "teva", "roemmers", "bayer", "induquimica", "sanofi",
  "pfizer", "abbott", "gsk", "novartis", "merck", "tecnoquimicas", "tq", "lusa", "lansier", "ahpharma", "farmaindustria",
  "marfan", "cipa", "ifarma", "infarmasa", "labot", "ecuadorian", "rider", "elea", "ivax", "sandoz", "mylan", "cinfa", "kern",
];
const NOISE =
  /\b(\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|gr|ml|ui|%)|\d+\s*(?:tabletas?|tabs?|capsulas?|comprimidos?|grageas?|ampollas?|sobres?|gotas?|jarabe|suspension|crema|gel|ovulos?|supositorios?|x\s*\d+)|tabletas?|capsulas?|comprimidos?|grageas?|jarabe|suspension|forte|plus|junior|infantil|adultos?|ninos?|retard|xr|sr|er)\b/g;

/** "Paracetamol 500 mg MK" → "paracetamol". Conserva el nombre original en caso de que quede vacío. */
export function cleanDrugName(raw: string): string {
  let t = strip(raw.toLowerCase()).replace(/[.,;()/]/g, " ");
  t = t.replace(NOISE, " ");
  t = t
    .split(/\s+/)
    .filter((w) => w && !LABS.includes(w) && !/^\d+$/.test(w))
    .join(" ")
    .trim();
  return t.length >= 3 ? t : strip(raw.toLowerCase()).trim();
}
