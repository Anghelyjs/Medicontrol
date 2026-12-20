import { normalize, strip } from "./normalize";
import { defaultTimes } from "@/lib/schedule/defaults";

export type VoiceDraft = {
  name: string;
  strength: string;
  dose_amount: number;
  dose_unit: string;
  per_day: number | null;
  interval_hours: number | null;
  times: string[];
};

export type VoiceResult =
  | { intent: "register"; draft: VoiceDraft; ambiguities: string[]; confidence: number }
  | { intent: "log_dose" | "skip_dose"; query: string }
  | { intent: "unknown" };

const STRENGTH = /(\d+(?:[.,]\d+)?)\s*(mg|miligramos?|mcg|microgramos?|gramos?|g|ui)\b/;
const DOSE = /(\d+(?:[.,]\d+)?)\s*(tabletas?|pastillas?|capsulas?|comprimidos?|gotas?|ml|cucharadas?|cucharaditas?|sobres?|ampollas?)/;
const FREQ = /(\d+)\s*(?:vez|veces)(?:\s+(?:al|por|cada|en el)\s+dia)?/;
const INTERVAL = /cada\s+(\d+)\s*horas?/;
const TIME = /\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm|de la (?:manana|tarde|noche|madrugada)|en la (?:manana|tarde|noche|madrugada))?(?![\d:])/g;

const STOP = new Set(["cada", "vez", "veces", "al", "a", "por", "en", "todos", "todas", "diario", "durante", "con", "despues", "antes", "y", "de", "para", "mg", "tabletas", "pastillas"]);
const FILLER = /^(?:(?:quiero|necesito|voy|tengo|que|debo|a|me|registrar|agregar|anadir|apuntar|añadir|tomar|tomo|toma|medicamento|medicina|pastilla|el|la|los|las|mi|un|una)\s+)+/;

function unit(u: string) {
  const s = u.replace(/s$/, "");
  return s === "capsula" ? "cápsula" : s;
}

function resolveHour(h: number, min: number, mer?: string): { time: string; ambiguous: boolean } {
  const f = (hh: number) => `${String(hh).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  const m = mer?.replace(/^(de|en) la /, "");
  if (m === "am" || m === "manana" || m === "madrugada") return { time: f(h === 12 ? 0 : h), ambiguous: false };
  if (m === "pm" || m === "tarde") return { time: f(h < 12 ? h + 12 : h), ambiguous: false };
  if (m === "noche") return { time: f(h === 12 ? 0 : h < 12 ? h + 12 : h), ambiguous: false };
  if (h === 0 || h >= 13) return { time: f(h % 24), ambiguous: false };
  // Sin am/pm: suposición razonable, pero se avisa
  const guess = h === 12 ? 12 : h >= 6 && h <= 11 ? h : h + 12;
  return { time: f(guess), ambiguous: true };
}

function extractName(text: string): string {
  let s = text.toLowerCase().replace(/[.,;:]/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) s = s.replace(FILLER, (m) => (strip(m).trim() ? "" : m));
  const out: string[] = [];
  for (const w of s.split(" ")) {
    const k = strip(w);
    if (!w || /\d/.test(w) || STOP.has(k) || /^(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)$/.test(k)) break;
    out.push(w);
    if (out.length >= 4) break;
  }
  const name = out.join(" ");
  return name ? name[0].toUpperCase() + name.slice(1) : "";
}

export function parseVoice(raw: string): VoiceResult {
  const text = raw.trim();
  if (!text) return { intent: "unknown" };
  const n = normalize(text);

  let t = n;
  const strengthM = t.match(STRENGTH);
  t = t.replace(STRENGTH, " ");
  const doseM = t.match(DOSE);
  t = t.replace(DOSE, " ");
  const freqM = t.match(FREQ);
  const intervalM = t.match(INTERVAL);
  t = t.replace(INTERVAL, " ").replace(FREQ, " ");

  // Horarios: tras "a las"/"a la", o cualquier hora con am/pm o ":"
  const marker = t.search(/\b(?:a|sobre) las?\b/);
  const seg = marker >= 0 ? t.slice(marker) : t;
  const rawTimes: { time: string; ambiguous: boolean; h: number }[] = [];
  for (const m of seg.matchAll(TIME)) {
    const h = Number(m[1]);
    const hasMarker = marker >= 0;
    if (h > 24 || (!hasMarker && !m[3] && !m[2])) continue;
    rawTimes.push({ ...resolveHour(h, m[2] ? Number(m[2]) : 0, m[3]), h });
  }

  const hasSchedule = Boolean(freqM || intervalM || rawTimes.length);
  const past = /\b(ya (me )?(tome|tomado|tome)|me tome|acabo de tomar|ya tome|tome|tomado)\b/.test(n);
  const skip = /\b(me salte|salte|omiti|me olvide de tomar|no me tome)\b/.test(n);

  if ((past || skip) && !hasSchedule) {
    const query = n
      .replace(/\b(ya|me|tome|tomado|acabo|de|tomar|salte|omiti|no|olvide|el|la|los|las|mi|mis|pastillas?|tabletas?|capsulas?|comprimidos?|dosis|medicamento|medicina|1|las|del|toma)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return { intent: skip ? "skip_dose" : "log_dose", query };
  }

  const name = extractName(text);
  if (!name && !hasSchedule) return { intent: "unknown" };

  const ambiguities: string[] = [];
  const perDay = freqM ? Number(freqM[1]) : null;
  const interval = intervalM ? Number(intervalM[1]) : null;
  let times = [...new Set(rawTimes.map((r) => r.time))].sort();

  const amb = rawTimes.filter((r) => r.ambiguous);
  if (amb.length) ambiguities.push(`Confirma si es de la mañana o de la tarde/noche: ${amb.map((a) => a.h).join(", ")}.`);

  if (!times.length) {
    times = defaultTimes(perDay, interval);
    ambiguities.push("No dijiste las horas: te sugerimos unas. Ajústalas a tu gusto.");
  } else if (perDay && perDay !== times.length) {
    ambiguities.push(`Dijiste ${perDay} veces al día pero ${times.length} horario(s). Revísalos.`);
  }
  if (!name) ambiguities.push("No se entendió el nombre del medicamento.");
  if (!hasSchedule) ambiguities.push("No dijiste cada cuánto lo tomas.");

  const strength = strengthM ? `${strengthM[1]} ${/^mi?l?i?g|^mg/.test(strengthM[2]) ? "mg" : /^mcg|^micro/.test(strengthM[2]) ? "mcg" : /^g/.test(strengthM[2]) ? "g" : strengthM[2]}` : "";

  return {
    intent: "register",
    draft: {
      name,
      strength,
      dose_amount: doseM ? Number(doseM[1].replace(",", ".")) : 1,
      dose_unit: doseM ? unit(doseM[2]) : "tableta",
      per_day: perDay,
      interval_hours: interval,
      times,
    },
    ambiguities,
    confidence: name && hasSchedule ? 0.9 : 0.4,
  };
}
