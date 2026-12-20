import { formatTime, relativeIn } from "@/lib/format";
import type { TreatmentView } from "@/lib/treatments/data";

export function statusChip(t: TreatmentView): { text: string; cls: string } {
  const p = t.progress;
  if (t.id === null) return { text: "Sin agrupar", cls: "bg-slate-100 text-slate-600" };
  if (p.completed) return { text: "✓ Completado", cls: "bg-emerald-100 text-emerald-800" };
  if (t.paused) return { text: "Pausado", cls: "bg-slate-200 text-slate-700" };
  if (p.notStarted) return { text: "Aún no empieza", cls: "bg-slate-100 text-slate-600" };
  if (p.daysTotal === null) return { text: "Continuo", cls: t.color.soft };
  if (p.daysLeft === 0) return { text: "Último día", cls: "bg-amber-100 text-amber-800" };
  return { text: `Día ${p.dayNumber} de ${p.daysTotal}`, cls: t.color.soft };
}

export function TreatmentBar({ t }: { t: TreatmentView }) {
  const p = t.progress;
  const pct = p.total ? Math.round((p.taken / p.total) * 100) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div role="progressbar" aria-label={`Progreso de ${t.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${t.color.bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-slate-500">
        {p.total ? `${p.taken} de ${p.total} tomas` : "Sin tomas"}
        {p.daysLeft !== null && !p.completed && ` · ${p.daysLeft === 0 ? "termina hoy" : `faltan ${p.daysLeft} día${p.daysLeft > 1 ? "s" : ""}`}`}
      </p>
    </div>
  );
}

/** Tarjeta compacta de tratamiento: progreso + próxima toma. */
export function TreatmentSummary({ t, tz, now }: { t: TreatmentView; tz: string; now: Date }) {
  const chip = statusChip(t);
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-3 w-3 shrink-0 rounded-full ${t.color.dot}`} />
          <h3 className="truncate font-bold text-slate-900" title={t.name}>{t.name}</h3>
        </div>
        <span className={`chip shrink-0 ${chip.cls}`}>{chip.text}</span>
      </div>
      <TreatmentBar t={t} />
      {t.progress.completed ? (
        <p className="text-sm text-emerald-700">Terminaste este tratamiento. 🎉</p>
      ) : t.next ? (
        <p className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="shrink-0">⏰</span>
          <span className="min-w-0 truncate" title={`${formatTime(t.next.event.scheduled_at, tz)} · ${t.next.med.name}`}>
            <b>{formatTime(t.next.event.scheduled_at, tz)}</b> · {t.next.med.name}
          </span>
          <span className="ml-auto shrink-0 text-xs text-slate-500">{relativeIn(new Date(t.next.event.scheduled_at).getTime() - now.getTime())}</span>
        </p>
      ) : (
        <p className="text-sm text-slate-500">No hay más tomas programadas por ahora.</p>
      )}
      {t.overdue > 0 && <p className="text-sm font-semibold text-amber-700">⚠️ {t.overdue} toma{t.overdue > 1 ? "s" : ""} atrasada{t.overdue > 1 ? "s" : ""}</p>}
    </div>
  );
}
