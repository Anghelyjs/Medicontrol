import type { DayState } from "@/lib/treatments/plan";
import type { Color } from "@/lib/treatments/colors";

/** done = relleno · por tomar = aro vacío · parcial = relleno con borde ámbar · omitido = relleno con borde rojo */
export function DayDot({ state, color }: { state: DayState; color: Color }) {
  const base = "inline-block h-2.5 w-2.5 rounded-full";
  if (state === "scheduled" || state === "today") return <span className={`${base} border-2 bg-white ${color.border}`} />;
  if (state === "partial") return <span className={`${base} ${color.dot} ring-2 ring-amber-400`} />;
  if (state === "missed") return <span className={`${base} ${color.dot} ring-2 ring-red-500`} />;
  return <span className={`${base} ${color.dot}`} />;
}
