"use client";

import { useState } from "react";

export function TreatmentPicker({
  treatments, defaultName = "", defaultId, allowNone = false,
}: { treatments: { id: string; name: string }[]; defaultName?: string; defaultId?: string | null; allowNone?: boolean }) {
  const [sel, setSel] = useState<string>(defaultId === null && allowNone ? "" : defaultId ?? "new");
  return (
    <div className="card flex flex-col gap-3 !border-teal-200 !bg-teal-50/40">
      <label className="field-label">
        ¿A qué tratamiento pertenece?
        <select name="treatment_id" value={sel} onChange={(e) => setSel(e.target.value)} className="input">
          <option value="new">➕ Nuevo tratamiento</option>
          {treatments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          {allowNone && <option value="">Sin tratamiento</option>}
        </select>
      </label>
      {sel === "new" && (
        <label className="field-label">
          Nombre del tratamiento
          <input name="treatment_name" defaultValue={defaultName} maxLength={80} placeholder="Ej. Gripe, Otitis, Gastritis…" className="input" />
          <span className="text-xs font-normal text-slate-500">Agrupa los medicamentos de una misma receta o consulta.</span>
        </label>
      )}
    </div>
  );
}
