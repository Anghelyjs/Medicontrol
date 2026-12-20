import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { DrugInfo } from "@/components/drug-info";
import { MedActions } from "@/components/med-actions";
import { TreatmentActions } from "@/components/treatment-actions";
import { TreatmentBar, statusChip } from "@/components/treatment-summary";
import { loadOverview, type MedRow } from "@/lib/treatments/data";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" }).format(new Date(d + "T12:00:00"));

function MedItem({ m }: { m: MedRow }) {
  return (
    <li className={`flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 ${m.is_active ? "" : "opacity-70"}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-base font-bold text-slate-900" title={m.name}>{m.name}</p>
          {!m.is_active && <span className="chip shrink-0 bg-slate-200 text-slate-700">Pausado</span>}
        </div>
        <p className="text-sm text-slate-500">
          {[m.strength, m.form].filter(Boolean).join(" · ")}
          {m.dose_amount && ` ${m.strength || m.form ? "· " : ""}${m.dose_amount} ${m.dose_unit ?? ""} por toma`}
        </p>
      </div>
      {m.times.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {m.times.map((t) => <span key={t} className="chip bg-white text-slate-700 ring-1 ring-slate-200">🕒 {t.slice(0, 5)}</span>)}
          {m.end_date && <span className="chip bg-white text-slate-500 ring-1 ring-slate-200">hasta {fmt(m.end_date)}</span>}
        </div>
      )}
      {m.instructions && <p className="rounded-xl bg-white p-2 text-sm text-slate-600">📝 {m.instructions}</p>}
      <DrugInfo name={m.name} />
      <MedActions id={m.id} active={m.is_active} />
    </li>
  );
}

export default async function TratamientosPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const o = await loadOverview(supabase, profile?.timezone ?? "America/Lima");
  const shown = o.treatments.filter((t) => t.meds.length || t.id);
  const current = shown.filter((t) => !t.progress.completed);
  const done = shown.filter((t) => t.progress.completed);

  const Section = ({ t }: { t: (typeof shown)[number] }) => {
    const chip = statusChip(t);
    return (
      <section className="card flex flex-col gap-3 !p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`h-3.5 w-3.5 shrink-0 rounded-full ${t.color.dot}`} />
            <h2 className="truncate text-lg font-bold text-slate-900" title={t.name}>{t.name}</h2>
          </div>
          <span className={`chip shrink-0 ${chip.cls}`}>{chip.text}</span>
        </div>
        <p className="text-xs text-slate-500">
          {t.progress.start && t.id ? `Desde ${fmt(t.progress.start)}` : ""}
          {t.progress.end ? ` · hasta ${fmt(t.progress.end)}` : t.id && t.meds.length ? " · sin fecha de fin" : ""}
          {t.doctor_name ? ` · ${t.doctor_name}` : ""}
        </p>
        {t.id && <TreatmentBar t={t} />}
        {t.meds.length === 0 && <p className="text-sm text-slate-500">Este tratamiento no tiene medicamentos todavía.</p>}
        <ul className="flex flex-col gap-3">{t.meds.map((m) => <MedItem key={m.id} m={m} />)}</ul>
        {t.id && <TreatmentActions id={t.id} name={t.name} />}
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mis tratamientos</h1>
          <p className="text-sm text-slate-500">{current.length ? `${current.length} en curso` : "Aún no tienes ninguno"}</p>
        </div>
        <Link href="/medicamentos/nuevo" className="btn-primary btn-sm">+ Nuevo</Link>
      </header>

      {!shown.length && (
        <div className="card flex flex-col items-center gap-3 py-10 text-center">
          <span className="text-5xl">🩺</span>
          <p className="font-semibold text-slate-800">Aún no hay tratamientos</p>
          <p className="max-w-xs text-sm text-slate-500">Escanea una receta, dicta o escribe tu medicamento. Cada receta o consulta forma un tratamiento.</p>
          <Link href="/medicamentos/nuevo" className="btn-primary">Agregar tratamiento</Link>
        </div>
      )}

      {current.map((t) => <Section key={t.id ?? "loose"} t={t} />)}

      {done.length > 0 && (
        <>
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Terminados</h2>
          {done.map((t) => <Section key={t.id ?? "loose"} t={t} />)}
        </>
      )}
    </div>
  );
}
