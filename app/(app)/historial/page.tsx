import { requireUser } from "@/lib/auth";
import { dayKey, formatDay, formatTime } from "@/lib/format";
import { HistoryRow } from "@/components/history-row";

export const dynamic = "force-dynamic";

export default async function HistorialPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const tz = profile?.timezone ?? "America/Lima";
  const now = new Date();
  const { data } = await supabase
    .from("dose_events")
    .select("id, scheduled_at, status, medications(name)")
    .gte("scheduled_at", new Date(now.getTime() - 14 * 86400e3).toISOString())
    .lte("scheduled_at", now.toISOString())
    .order("scheduled_at", { ascending: false });

  const rows = data ?? [];
  const resolved = rows.filter((r) => r.status !== "pending");
  const takenN = resolved.filter((r) => r.status === "taken").length;
  const adherence = resolved.length ? Math.round((takenN / resolved.length) * 100) : null;

  const message =
    adherence === null
      ? null
      : adherence >= 90
        ? "¡Excelente! Vas muy bien con tu tratamiento"
        : adherence >= 70
          ? "Vas bien, intenta no olvidar ninguna toma"
          : "Has omitido varias tomas, intenta activar los recordatorios";

  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = dayKey(r.scheduled_at, tz);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-slate-900">Historial</h1>
      <div className="rounded-3xl bg-gradient-to-br from-teal-600 to-teal-800 p-5 text-white shadow-lg shadow-teal-700/25">
        <div className="flex items-center gap-4">
          <div className="text-5xl font-extrabold tabular-nums">{adherence === null ? "—" : `${adherence}%`}</div>
          <div className="min-w-0 text-sm text-teal-50">
            <p className="font-semibold text-white">Tomas cumplidas, últimos 14 días</p>
            <p>{resolved.length ? `${takenN} de ${resolved.length} tomas registradas` : "Aún sin datos"}</p>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="Tomas cumplidas"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={adherence ?? 0}
          className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/25"
        >
          <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${adherence ?? 0}%` }} />
        </div>
        {message && <p className="mt-3 text-sm font-semibold text-white">{message}</p>}
      </div>
      <p className="px-1 text-xs text-slate-500">Toca un registro para corregirlo o eliminarlo.</p>

      {[...groups.entries()].map(([k, list]) => (
        <div key={k} className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-semibold capitalize text-slate-500">{formatDay(list[0].scheduled_at, tz)}</h2>
          <ul className="card divide-y divide-slate-100 !p-0">
            {list.map((r) => (
              <HistoryRow key={r.id} id={r.id} time={formatTime(r.scheduled_at, tz)} name={(r.medications as unknown as { name: string } | null)?.name ?? "—"} status={r.status as "taken"} />
            ))}
          </ul>
        </div>
      ))}
      {!rows.length && (
        <div className="card flex flex-col items-center gap-2 py-10 text-center">
          <span className="text-5xl">📋</span>
          <p className="font-semibold text-slate-800">Todavía no hay tomas registradas</p>
          <p className="max-w-xs text-sm text-slate-500">Aquí verás tu historial y cuánto sigues tu tratamiento.</p>
        </div>
      )}
    </section>
  );
}
