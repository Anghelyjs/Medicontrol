"use client";

import { useActionState, useState } from "react";
import { createMedication, updateMedication, type FormState } from "@/app/(app)/medicamentos/actions";
import { COMMON_MEDS } from "@/lib/suggestions";
import { TreatmentPicker } from "@/components/treatment-picker";

const DEFAULT_TIMES: Record<number, string[]> = {
  1: ["08:00"],
  2: ["08:00", "20:00"],
  3: ["06:00", "14:00", "22:00"],
  4: ["06:00", "12:00", "18:00", "00:00"],
};

export type FormInitial = {
  name?: string; strength?: string; form?: string; dose_amount?: number; dose_unit?: string; times?: string[];
  quantity?: number; instructions?: string; end_date?: string; treatment_id?: string | null;
};
export type TreatmentOption = { id: string; name: string };

export function MedicationForm({
  initial, editId, treatments = [], source = "manual", defaultTreatmentName,
}: { initial?: FormInitial; editId?: string; treatments?: TreatmentOption[]; source?: "manual" | "voice"; defaultTreatmentName?: string }) {
  const action0 = editId ? updateMedication.bind(null, editId) : createMedication;
  const [state, action, pending] = useActionState<FormState, FormData>(action0, {});
  const [times, setTimes] = useState<string[]>(initial?.times?.length ? initial.times : ["08:00"]);

  return (
    <form action={action} className="flex flex-col gap-5">
      <datalist id="meds-suggest">{COMMON_MEDS.map((m) => <option key={m} value={m} />)}</datalist>
      <input type="hidden" name="source" value={source} />
      <TreatmentPicker treatments={treatments} defaultName={defaultTreatmentName} defaultId={editId ? (initial?.treatment_id ?? null) : undefined} allowNone={!!editId} />

      <div className="card flex flex-col gap-4">
        <label className="field-label">
          Medicamento *
          <input name="name" list="meds-suggest" required autoComplete="off" defaultValue={initial?.name} placeholder="Ej. Ibuprofeno" className="input" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field-label">
            Concentración
            <input name="strength" defaultValue={initial?.strength} placeholder="400 mg" className="input" />
          </label>
          <label className="field-label">
            Presentación
            <input name="form" defaultValue={initial?.form} placeholder="tableta" className="input" />
          </label>
          <label className="field-label">
            Dosis por toma *
            <input name="dose_amount" type="number" inputMode="decimal" step="0.25" min="0.25" required defaultValue={initial?.dose_amount ?? 1} className="input" />
          </label>
          <label className="field-label">
            Unidad *
            <input name="dose_unit" required defaultValue={initial?.dose_unit ?? "tableta"} className="input" />
          </label>
        </div>
      </div>

      <fieldset className="card flex flex-col gap-3">
        <legend className="sr-only">Horarios</legend>
        <p className="text-sm font-semibold text-slate-800">¿Cuántas veces al día? *</p>
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => setTimes(DEFAULT_TIMES[n])}
              className={`rounded-2xl border py-3 text-base font-bold transition ${times.length === n ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-300 text-slate-600"}`}
            >
              {n}×
            </button>
          ))}
        </div>
        {times.map((t, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="time"
              name="times"
              required
              value={t}
              onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
              className="input"
              aria-label={`Horario ${i + 1}`}
            />
            {times.length > 1 && (
              <button type="button" aria-label="Quitar horario" onClick={() => setTimes(times.filter((_, j) => j !== i))} className="btn-secondary !px-4">
                ✕
              </button>
            )}
          </div>
        ))}
        {times.length < 12 && (
          <button type="button" onClick={() => setTimes([...times, "12:00"])} className="self-start text-sm font-semibold text-teal-700">
            + Agregar horario
          </button>
        )}
      </fieldset>

      <div className="card grid grid-cols-2 gap-3">
        <label className="field-label">
          Cantidad entregada
          <input name="quantity" type="number" inputMode="numeric" min="0" defaultValue={initial?.quantity} placeholder="30" className="input" />
        </label>
        {editId ? (
          <label className="field-label">
            Último día
            <input name="end_date" type="date" defaultValue={initial?.end_date} className="input" />
          </label>
        ) : (
          <label className="field-label">
            Duración (días)
            <input name="duration_days" type="number" inputMode="numeric" min="1" placeholder="10" className="input" />
          </label>
        )}
        <label className="field-label col-span-2">
          Indicaciones
          <textarea name="instructions" rows={2} defaultValue={initial?.instructions} placeholder="Tomar con alimentos" className="input" />
        </label>
      </div>

      {state.error && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "Guardando…" : editId ? "Guardar cambios" : "Guardar y programar"}</button>
    </form>
  );
}
