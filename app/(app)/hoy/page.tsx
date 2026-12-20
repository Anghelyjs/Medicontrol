import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { DoseCard, type DoseView } from "@/components/dose-card";
import { VoiceDose } from "@/components/voice-dose";
import { ProgressRing } from "@/components/progress-ring";
import { TreatmentSummary } from "@/components/treatment-summary";
import { WeekStrip } from "@/components/week-strip";
import { formatTime, relativeIn } from "@/lib/format";
import { ensureUpcomingEvents } from "@/lib/schedule/ensure";
import { loadOverview, type EventRow, type MedRow } from "@/lib/treatments/data";
import { dayOf } from "@/lib/treatments/plan";

export const dynamic = "force-dynamic";

export default async function HoyPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone, full_name").eq("id", user.id).single();
  const tz = profile?.timezone ?? "America/Lima";
  await ensureUpcomingEvents(supabase, user.id);

  const now = new Date();
  const o = await loadOverview(supabase, tz, now);
  const medById = new Map<string, MedRow>(o.meds.map((m) => [m.id, m]));
  const trOfMed = new Map(o.treatments.flatMap((t) => t.meds.map((m) => [m.id, t] as const)));

  const todays = o.events.filter((e) => dayOf(e.scheduled_at, tz) === o.today);
  const toView = (e: EventRow): DoseView => {
    const med = medById.get(e.medication_id);
    return {
      id: e.id,
      time: formatTime(e.scheduled_at, tz),
      status: e.status as DoseView["status"],
      name: [med?.name, med?.strength].filter(Boolean).join(" "),
      detail: med?.dose_amount ? `${med.dose_amount} ${med.dose_unit ?? ""}`.trim() : "",
      overdue: e.status === "pending" && new Date(e.scheduled_at) < now,
    };
  };
  const isOpen = (e: EventRow) => e.status === "pending" || e.status === "missed";
  const closed = todays.filter((e) => !isOpen(e));
  const taken = todays.filter((e) => e.status === "taken").length;
  const overdue = todays.filter((e) => e.status === "pending" && new Date(e.scheduled_at) < now).length;

  // "Por tomar" agrupado por tratamiento (en el orden de la lista de tratamientos)
  const groups = o.treatments
    .map((t) => ({ t, doses: todays.filter((e) => isOpen(e) && trOfMed.get(e.medication_id) === t).map(toView) }))
    .filter((g) => g.doses.length);

  const active = o.treatments.filter((t) => !t.progress.completed && !t.paused && (t.id !== null || t.meds.length));
  const next = o.events.find((e) => e.status === "pending" && new Date(e.scheduled_at) >= now);
  const nextView = next ? toView(next) : null;
  const nextTr = next ? trOfMed.get(next.medication_id) : null;

  const dateLabel = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).format(now));
  const greet = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  const first = profile?.full_name?.split(" ")[0];

  return (
    <section className="flex flex-col gap-5">
      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-600 to-teal-800 p-5 text-white shadow-lg shadow-teal-700/25">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm capitalize text-teal-100">{dateLabel}</p>
            <h1 className="truncate text-2xl font-bold">{greet}{first ? `, ${first}` : ""}</h1>
            <p className="mt-1 text-sm text-teal-50">
              {todays.length === 0
                ? "No tienes tomas hoy."
                : overdue
                  ? `Tienes ${overdue} toma${overdue > 1 ? "s" : ""} atrasada${overdue > 1 ? "s" : ""}.`
                  : taken === todays.length
                    ? "¡Completaste todo por hoy! 🎉"
                    : "Vas muy bien, sigue así."}
            </p>
          </div>
          {todays.length > 0 && <ProgressRing done={taken} total={todays.length} />}
        </div>
        {nextView && next && (
          <div className="mt-4 flex min-w-0 items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
            <span className="shrink-0 text-xl">⏰</span>
            <p className="min-w-0 flex-1 text-sm">
              Próxima toma <b>{relativeIn(new Date(next.scheduled_at).getTime() - now.getTime())}</b>
              <span className="block truncate text-teal-50" title={`${nextView.time} · ${nextView.name}`}>
                {nextView.time} · {nextView.name}{nextTr?.id ? ` · ${nextTr.name}` : ""}
              </span>
            </p>
          </div>
        )}
      </header>

      <WeekStrip o={o} />

      {todays.length > 0 && <VoiceDose />}

      {active.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Mis tratamientos</h2>
          {active.map((t) => <TreatmentSummary key={t.id ?? "loose"} t={t} tz={tz} now={now} />)}
        </div>
      )}

      {groups.map(({ t, doses }) => (
        <div key={t.id ?? "loose"} className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 px-1 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <span className={`h-2.5 w-2.5 rounded-full ${t.color.dot}`} />
            <span className="truncate">{t.id ? t.name : "Otros medicamentos"} · por tomar hoy</span>
          </h2>
          <ul className="flex flex-col gap-3">{doses.map((d) => <DoseCard key={d.id} d={d} />)}</ul>
        </div>
      ))}

      {closed.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Registradas hoy</h2>
          <ul className="flex flex-col gap-3">{closed.map((e) => <DoseCard key={e.id} d={toView(e)} />)}</ul>
        </div>
      )}

      {o.meds.length === 0 && (
        <div className="card flex flex-col items-center gap-3 py-8 text-center">
          <span className="text-5xl">🌿</span>
          <p className="font-semibold text-slate-800">Aún no tienes tratamientos</p>
          <p className="max-w-xs text-sm text-slate-500">Escanea una receta, dicta o escribe tu medicamento, y te avisaremos 5 minutos antes de cada toma.</p>
          <Link href="/medicamentos/nuevo" className="btn-primary">Agregar tratamiento</Link>
        </div>
      )}
    </section>
  );
}
