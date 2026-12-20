import "server-only";
import { strip } from "@/lib/voice/normalize";

const BASE = "https://cima.aemps.es/cima/rest";

type CimaDoc = { tipo: number; urlHtml?: string; url?: string };
export type CimaMed = {
  nregistro: string;
  nombre: string;
  generico?: boolean;
  vtm?: { nombre: string };
  docs?: CimaDoc[];
  viasAdministracion?: { nombre: string }[];
};

const norm = (s: string) => strip(s.toLowerCase()).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const hasLeaflet = (m: CimaMed) => !!m.docs?.some((d) => d.tipo === 2);

/** Elige el mejor candidato: principio activo único igual a la búsqueda, con prospecto, genérico y oral primero. */
export function pickCandidate(results: CimaMed[], query: string): CimaMed | null {
  const q = norm(query);
  const withLeaflet = results.filter(hasLeaflet);
  const score = (m: CimaMed) =>
    (m.vtm && norm(m.vtm.nombre) === q ? 4 : 0) +
    (norm(m.nombre).startsWith(q) ? 2 : 0) +
    (m.generico ? 1 : 0) -
    (m.nombre.includes("(") ? 1 : 0) +
    (m.viasAdministracion?.some((v) => /oral/i.test(v.nombre)) ? 1 : 0);
  const best = [...withLeaflet].sort((a, b) => score(b) - score(a))[0];
  return best && score(best) >= 2 ? best : null;
}

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
  return res.ok ? ((await res.json()) as T) : null;
}

export async function findMedication(name: string): Promise<CimaMed | null> {
  const q = encodeURIComponent(name);
  const byIngredient = await getJson<{ resultados?: CimaMed[] }>(`${BASE}/medicamentos?practiv1=${q}&comerc=1&pagesize=60`);
  const a = pickCandidate(byIngredient?.resultados ?? [], name);
  if (a) return a;
  const byName = await getJson<{ resultados?: CimaMed[] }>(`${BASE}/medicamentos?nombre=${q}&comerc=1&pagesize=15`);
  return pickCandidate(byName?.resultados ?? [], name);
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t\r]+/g, " ").replace(/ *\n */g, "\n").replace(/\n+/g, "\n").trim();
}

/** Secciones del prospecto: 1 = para qué sirve, 2 = antes de tomar (contraindicaciones, interacciones), 4 = efectos adversos. */
export async function fetchLeaflet(nregistro: string): Promise<{ uso: string; antes: string; efectos: string }> {
  const get = async (sec: number) => {
    const res = await fetch(`${BASE}/docSegmentado/contenido/2?nregistro=${nregistro}&seccion=${sec}`, {
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return "";
    const raw = await res.text();
    try {
      const j = JSON.parse(raw);
      const items = Array.isArray(j) ? j : [j];
      return htmlToText(items.map((i: { contenido?: string }) => i.contenido ?? "").join("\n"));
    } catch {
      return htmlToText(raw);
    }
  };
  const [uso, antes, efectos] = await Promise.all([get(1), get(2), get(4)]);
  const cut = (t: string, n: number) => t.slice(0, n);
  // La sección 2 es larga: conserva el inicio (contraindicaciones) y el tramo de "otros medicamentos" (interacciones)
  let antesTxt = antes;
  if (antes.length > 9000) {
    const i = antes.search(/otros medicamentos/i);
    antesTxt = i > 3500 ? antes.slice(0, 3500) + "\n[…]\n" + antes.slice(i, i + 5000) : antes.slice(0, 9000);
  }
  return { uso: cut(uso, 2500), antes: antesTxt, efectos: cut(efectos, 6000) };
}

export const leafletUrl = (m: CimaMed) => m.docs?.find((d) => d.tipo === 2)?.urlHtml ?? `https://cima.aemps.es/cima/publico/detalle.html?nregistro=${m.nregistro}`;
