export function formatTime(iso: string, tz: string) {
  return new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: tz }).format(new Date(iso));
}
export function formatDay(iso: string, tz: string) {
  return new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).format(new Date(iso));
}
export function dayKey(iso: string, tz: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: tz }).format(new Date(iso)); // YYYY-MM-DD
}
export function relativeIn(ms: number) {
  const min = Math.round(ms / 60000);
  if (min <= 1) return "en un momento";
  if (min < 60) return `en ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h >= 24 ? `en ${Math.round(h / 24)} d` : `en ${h} h${m ? ` ${m} min` : ""}`;
}
