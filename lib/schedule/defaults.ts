/** Horarios sugeridos cuando la receta no los indica (siempre se confirman con el usuario). */
export function defaultTimes(perDay?: number | null, intervalHours?: number | null): string[] {
  const n = perDay && perDay > 0 ? perDay : intervalHours && intervalHours > 0 ? Math.round(24 / intervalHours) : 1;
  const count = Math.min(Math.max(n, 1), 12);
  const presets: Record<number, string[]> = {
    1: ["08:00"],
    2: ["08:00", "20:00"],
    3: ["06:00", "14:00", "22:00"],
    4: ["06:00", "12:00", "18:00", "00:00"],
  };
  if (presets[count]) return presets[count];
  const step = 24 / count;
  return Array.from({ length: count }, (_, i) => {
    const h = Math.floor((8 + i * step) % 24);
    return `${String(h).padStart(2, "0")}:00`;
  }).sort();
}
