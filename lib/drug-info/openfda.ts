import "server-only";
import { htmlToText } from "./cima";

type Label = Record<string, string[] | undefined>;
const join = (l: Label, ...keys: string[]) => keys.flatMap((k) => l[k] ?? []).join("\n");

export function labelToSections(l: Label) {
  const cut = (t: string, n: number) => htmlToText(t).slice(0, n);
  return {
    uso: cut(join(l, "indications_and_usage"), 2500),
    antes: cut(join(l, "contraindications") + "\n" + join(l, "warnings_and_cautions", "warnings") + "\n" + join(l, "drug_interactions"), 9000),
    efectos: cut(join(l, "adverse_reactions"), 6000),
  };
}

/** Busca la etiqueta (prospecto) FDA de un principio activo en inglés, p. ej. "naproxen". */
export async function fetchFdaLabel(genericEn: string) {
  const q = genericEn.replace(/[^a-zA-Z0-9 \-]/g, "").trim();
  if (q.length < 3) return null;
  const url = `https://api.fda.gov/drug/label.json?search=openfda.generic_name.exact:"${encodeURIComponent(q.toUpperCase())}"&limit=5`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const j = (await res.json()) as { results?: (Label & { openfda?: { brand_name?: string[] } })[] };
  const best = (j.results ?? []).find((r) => r.indications_and_usage && (r.adverse_reactions || r.warnings));
  if (!best) return null;
  return {
    sections: labelToSections(best),
    reference: best.openfda?.brand_name?.[0] ?? q,
    url: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${encodeURIComponent(q)}`,
  };
}
