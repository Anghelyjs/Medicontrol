import Link from "next/link";
import { DateTime } from "luxon";
import { marksForDay, type Overview } from "@/lib/treatments/data";
import { DayDot } from "./day-dot";

const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

export function WeekStrip({ o }: { o: Overview }) {
  const start = DateTime.fromISO(o.today).startOf("week"); // lunes
  return (
    <nav aria-label="Esta semana" className="card !p-2">
      <ul className="grid grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => {
          const d = start.plus({ days: i });
          const day = d.toISODate()!;
          const marks = marksForDay(o, day);
          const isToday = day === o.today;
          return (
            <li key={day}>
              <Link
                href={`/calendario?m=${day.slice(0, 7)}&d=${day}`}
                aria-label={`${d.setLocale("es").toFormat("cccc d 'de' LLLL")}${marks.length ? `, ${marks.length} tratamiento(s)` : ""}`}
                className={`flex flex-col items-center gap-1 rounded-2xl py-2 transition ${isToday ? "bg-teal-600 text-white shadow-sm" : "text-slate-700"}`}
              >
                <span className={`text-[11px] font-semibold ${isToday ? "text-teal-100" : "text-slate-400"}`}>{LETTERS[i]}</span>
                <span className="text-base font-bold tabular-nums">{d.day}</span>
                <span className="flex h-3 items-center gap-0.5">
                  {marks.slice(0, 3).map((m) => (
                    <span key={m.treatmentId ?? "x"} className={isToday ? "rounded-full bg-white p-px" : ""}><DayDot state={m.state} color={m.color} /></span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
