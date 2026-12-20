import { strip } from "./normalize";

const words = (s: string) => strip(s.toLowerCase()).split(/[^a-z0-9]+/).filter(Boolean);

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function tokenScore(q: string, w: string): number {
  if (q === w) return 1;
  if (q.length >= 4 && (w.startsWith(q) || q.startsWith(w))) return 0.9;
  const d = lev(q, w);
  if (d <= 1 && Math.min(q.length, w.length) >= 4) return 0.8;
  if (d <= 2 && Math.min(q.length, w.length) >= 7) return 0.7;
  return 0;
}

/** 0..1: qué tan bien una frase hablada coincide con el nombre de un medicamento. */
export function nameScore(query: string, medName: string): number {
  const q = words(query);
  const m = words(medName);
  if (!q.length || !m.length) return 0;
  const scores = q.map((qt) => Math.max(...m.map((mt) => tokenScore(qt, mt))));
  return scores.reduce((a, b) => a + b, 0) / q.length;
}

export function rankMedications<T extends { name: string }>(query: string, meds: T[], min = 0.6) {
  return meds
    .map((m) => ({ med: m, score: nameScore(query, m.name) }))
    .filter((r) => r.score >= min)
    .sort((a, b) => b.score - a.score);
}

export type EventLite = { id: string; medication_id: string; scheduled_at: string; status: string };

/** Toma pendiente más cercana a "ahora" dentro de [-3 h, +90 min]. */
export function pickEvent(events: EventLite[], medicationId: string, now: Date): EventLite | null {
  const lo = now.getTime() - 3 * 3600e3;
  const hi = now.getTime() + 90 * 60e3;
  const c = events
    .filter((e) => e.medication_id === medicationId && (e.status === "pending" || e.status === "missed"))
    .filter((e) => {
      const t = new Date(e.scheduled_at).getTime();
      return t >= lo && t <= hi;
    })
    .sort((a, b) => Math.abs(new Date(a.scheduled_at).getTime() - now.getTime()) - Math.abs(new Date(b.scheduled_at).getTime() - now.getTime()));
  return c[0] ?? null;
}
