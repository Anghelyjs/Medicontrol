import Link from "next/link";
import { DateTime } from "luxon";
import { requireUser } from "@/lib/auth";
import { DayDot } from "@/components/day-dot";
import { marksForDay, loadOverview, type Overview } from "@/lib/treatments/data";
import { dayOf } from "@/lib/treatments/plan";
import { formatTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const HEAD = ["L", "M", "M", "J", "V", "S", "D"];

export default async function CalendarioPage({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const tz = profile?.timezone ?? "America/Lima";
  const o = await loadOverview(supabase, tz);

  const valid = (s?: string, re = /^\d{4}-\d{2}(-\d{2})?$/) => (s && re.test(s) ? s : undefined);
  const sel = valid(sp.d, /^\d{4}-\d{2}-\d{2}$/) ?? o.today;
  const month = DateTime.fromISO(valid(sp.m, /^\d{4}-\d{2}$/) ?? sel.slice(0, 7) + "-01").startOf("month");
  const first = month.startOf("week");
  const cells = Array.from({ length: 42 }, (_, i) => first.plus({ days: i })).filter((d, i) => i < 35 || d.month === month.month);
  const prev = month.minus({ months: 1 }).toFormat("yyyy-MM");
  const next = month.plus({ months: 1 }).toFormat("yyyy-MM");
  const title = month.setLocale("es").toFormat("LLLL yyyy");

  const detail = detailFor(o, sel);

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-slate-900">Calendario</h1>

      <div className="card flex flex-col gap-3 !p-3">
        <div className="flex items-center justify-between">
          <Link href={`/calendario?m=${prev}`} aria-label="Mes anterior" className="btn-secondary btn-sm !px-4">‹</Link>
          <h2 className="text-lg font-bold capitalize text-slate-900">{title}</h2>
          <Link href={`/calendario?m=${next}`} aria-label="Mes siguiente" className="btn-secondary btn-sm !px-4">›</Link>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">{HEAD.map((h, i) => <span key={i}>{h}</span>)}</div>
        <ul className="grid grid-cols-7 gap-y-1">
          {cells.map((d) => {
            const day = d.toISODate()!;
            const inMonth = d.month === month.month;
            const marks = marksForDay(o, day);
            const isToday = day === o.today;
            const isSel = day === sel;
            return (
              <li key={day}>
                <Link
                  href={`/calendario?m=${month.toFormat("yyyy-MM")}&d=${day}`}
                  aria-label={`${d.setLocale("es").toFormat("cccc d 'de' LLLL")}${marks.length ? `: ${marks.map((m) => m.name).join(", ")}` : ""}`}
                  aria-current={isToday ? "date" : undefined}
                  className={`mx-auto flex h-12 w-11 flex-col items-center justify-center gap-0.5 rounded-2xl text-sm font-semibold tabular-nums transition ${
                    isSel ? "bg-teal-600 text-white shadow" : isToday ? "bg-teal-50 text-teal-800 ring-2 ring-teal-500" : inMonth ? "text-slate-800" : "text-slate-300"
                  }`}
                >
                  {d.day}
                  <span className="flex h-3 items-center gap-0.5">
                    {marks.slice(0, 3).map((m) => (
                      <span key={m.treatmentId ?? "x"} className={isSel ? "rounded-full bg-white p-px" : ""}><DayDot state={m.state} color={m.color} /></span>
                    ))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href={`/calendario?m=${o.today.slice(0, 7)}&d=${o.today}`} className="self-center text-sm font-semibold text-teal-700">Ir a hoy</Link>
      </div>

      <div className="card flex flex-col gap-2 text-xs text-slate-600">
        <p className="font-semibold text-slate-800">Cómo leerlo</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-slate-500 bg-white" /> Por tomar</span>
          <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-500" /> Cumplido</span>
          <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-500 ring-2 ring-amber-400" /> Parcial</span>
          <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-500 ring-2 ring-red-500" /> Sin tomar</span>
        </div>
        {o.treatments.filter((t) => t.id && t.meds.length).length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {o.treatments.filter((t) => t.id && t.meds.length).map((t) => (
              <li key={t.id} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${t.color.dot}`} /> {t.name}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="px-1 text-sm font-semibold capitalize text-slate-500">
          {DateTime.fromISO(sel).setLocale("es").toFormat("cccc d 'de' LLLL")}{sel === o.today ? " · hoy" : ""}
        </h2>
        {detail.length === 0 && <p className="card text-sm text-slate-500">No hay tomas programadas este día.</p>}
        {detail.map((g) => (
          <div key={g.name} className="card flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex min-w-0 items-center gap-2 font-bold text-slate-900"><span className={`h-3 w-3 shrink-0 rounded-full ${g.color.dot}`} /><span className="truncate">{g.name}</span></h3>
              <span className="chip shrink-0 bg-slate-100 text-slate-700">{g.taken} de {g.total}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {g.rows.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate"><b className="tabular-nums">{r.time}</b> · {r.med}</span>
                  <span className="shrink-0">{r.icon}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function detailFor(o: Overview, day: string) {
  const now = new Date();
  return marksForDay(o, day).map((mk) => {
    const t = o.treatments.find((x) => x.id === mk.treatmentId)!;
    const rows: { time: string; med: string; icon: string; at: number }[] = [];
    for (const m of t.meds) {
      const evs = o.events.filter((e) => e.medication_id === m.id && e.schedule_id && dayOf(e.scheduled_at, o.tz) === day);
      if (evs.length) {
        for (const e of evs) {
          const past = new Date(e.scheduled_at) < now;
          rows.push({ time: formatTime(e.scheduled_at, o.tz), med: m.name, at: new Date(e.scheduled_at).getTime(),
            icon: e.status === "taken" ? "✅" : e.status === "skipped" ? "⏭️" : e.status === "missed" || (past && day < o.today) ? "⚠️" : "⏳" });
        }
      } else if (m.is_active && day >= m.start_date && (!m.end_date || day <= m.end_date)) {
        for (const tm of m.times) {
          const at = DateTime.fromISO(`${day}T${tm.slice(0, 5)}`, { zone: o.tz });
          if (at >= DateTime.fromISO(m.created_at)) rows.push({ time: formatTime(at.toISO()!, o.tz), med: m.name, icon: "⏳", at: at.toMillis() });
        }
      }
    }
    return { name: mk.name, color: mk.color, taken: mk.taken, total: mk.total, rows: rows.sort((a, b) => a.at - b.at) };
  });
}
