"use client";

import { useTransition } from "react";
import { setDoseStatus } from "@/app/(app)/hoy/actions";
import { IconCheck } from "./icons";

export type DoseView = {
  id: string;
  time: string;
  status: "pending" | "taken" | "skipped" | "missed";
  name: string;
  detail: string;
  overdue: boolean;
  treatment?: string;
};

const CHIP = {
  taken: ["Tomada", "bg-teal-100 text-teal-800"],
  skipped: ["Omitida", "bg-slate-200 text-slate-700"],
  missed: ["Sin registrar", "bg-amber-100 text-amber-800"],
  pending: ["Pendiente", "bg-sky-100 text-sky-800"],
} as const;

export function DoseCard({ d }: { d: DoseView }) {
  const [pending, start] = useTransition();
  const open = d.status === "pending" || d.status === "missed";
  const [label, tone] = d.overdue && d.status === "pending" ? (["Atrasada", "bg-amber-100 text-amber-800"] as const) : CHIP[d.status];
  return (
    <li
      id={`dose-${d.id}`}
      data-overdue={d.overdue ? "true" : undefined}
      className={`card flex flex-col gap-3 ${d.status === "taken" ? "!border-teal-200 !bg-teal-50/60" : d.overdue ? "!border-amber-300 !bg-amber-50/60" : ""}`}
    >
      <div className="flex items-start gap-3">
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${d.status === "taken" ? "bg-teal-600 text-white" : "bg-teal-50 text-teal-700"}`}>
          {d.status === "taken" ? <IconCheck /> : <span className="text-xl">💊</span>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xl font-bold tabular-nums text-slate-900">{d.time}</p>
            <span className={`chip ${tone}`}>{label}</span>
          </div>
          <p className="truncate font-semibold text-slate-800" title={d.name}>{d.name}</p>
          {d.detail && <p className="text-sm text-slate-500">{d.detail}</p>}
        </div>
      </div>

      {open ? (
        <div className="grid grid-cols-3 gap-2">
          <button disabled={pending} onClick={() => start(() => setDoseStatus(d.id, "taken"))} className="btn-primary col-span-2">
            Ya la tomé
          </button>
          <button disabled={pending} onClick={() => start(() => setDoseStatus(d.id, "skipped"))} className="btn-secondary !text-sm">
            Omitir
          </button>
        </div>
      ) : (
        <button disabled={pending} onClick={() => start(() => setDoseStatus(d.id, "pending"))} className="self-start text-sm font-medium text-slate-500 underline">
          Deshacer
        </button>
      )}
    </li>
  );
}
