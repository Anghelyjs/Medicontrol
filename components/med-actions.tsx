"use client";

import Link from "next/link";
import { useTransition } from "react";
import { deleteMedication, setMedicationActive } from "@/app/(app)/medicamentos/actions";

export function MedActions({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="grid grid-cols-3 gap-2">
      <Link href={`/medicamentos/${id}/editar`} className="btn-secondary btn-sm">✏️ Editar</Link>
      <button disabled={pending} onClick={() => start(() => setMedicationActive(id, !active))} className="btn-secondary btn-sm">
        {active ? "⏸ Pausar" : "▶ Reactivar"}
      </button>
      <button
        disabled={pending}
        onClick={() => confirm("¿Eliminar este medicamento y todo su historial? Esta acción no se puede deshacer.") && start(() => deleteMedication(id))}
        className="btn-danger btn-sm"
      >
        🗑 Borrar
      </button>
    </div>
  );
}
