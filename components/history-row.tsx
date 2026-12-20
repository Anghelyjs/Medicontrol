"use client";

import { useState, useTransition } from "react";
import { deleteDose, setDoseStatus } from "@/app/(app)/hoy/actions";

const LABEL = {
  taken: ["Tomada", "bg-teal-100 text-teal-800"],
  skipped: ["Omitida", "bg-slate-200 text-slate-700"],
  missed: ["Sin registrar", "bg-amber-100 text-amber-800"],
  pending: ["Pendiente", "bg-sky-100 text-sky-800"],
} as const;

export function HistoryRow({ id, time, name, status }: { id: string; time: string; name: string; status: keyof typeof LABEL }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [label, tone] = LABEL[status];
  return (
    <li className="px-4 py-3">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block truncate font-semibold text-slate-900">{name}</span>
          <span className="text-sm tabular-nums text-slate-500">{time}</span>
        </span>
        <span className={`chip shrink-0 ${tone}`}>{label}</span>
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-2 rounded-2xl bg-slate-50 p-3">
          <p className="text-xs font-medium text-slate-500">¿Algo está mal? Corrige este registro:</p>
          <div className="grid grid-cols-3 gap-2">
            {(["taken", "skipped", "pending"] as const).map((s) => (
              <button
                key={s}
                disabled={pending || s === status}
                onClick={() => start(async () => { await setDoseStatus(id, s); setOpen(false); })}
                className={`btn-sm rounded-xl border px-2 py-2 text-xs font-semibold ${s === status ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-300 bg-white text-slate-700"} disabled:opacity-60`}
              >
                {s === "taken" ? "Tomada" : s === "skipped" ? "Omitida" : "Pendiente"}
              </button>
            ))}
          </div>
          <button
            disabled={pending}
            onClick={() => confirm("¿Eliminar este registro del historial?") && start(async () => { await deleteDose(id); })}
            className="btn-danger btn-sm"
          >
            🗑 Eliminar registro
          </button>
        </div>
      )}
    </li>
  );
}
