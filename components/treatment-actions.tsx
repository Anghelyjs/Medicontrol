"use client";

import { useTransition } from "react";
import { deleteTreatment, renameTreatment } from "@/app/(app)/medicamentos/actions";

export function TreatmentActions({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <button
        disabled={pending}
        onClick={() => {
          const n = prompt("Nuevo nombre del tratamiento:", name);
          if (n && n.trim() && n.trim() !== name) start(() => renameTreatment(id, n));
        }}
        className="btn-secondary btn-sm"
      >
        ✏️ Renombrar
      </button>
      <button
        disabled={pending}
        onClick={() => confirm(`¿Eliminar el tratamiento «${name}» con TODOS sus medicamentos y su historial? No se puede deshacer.`) && start(() => deleteTreatment(id))}
        className="btn-danger btn-sm"
      >
        🗑 Eliminar tratamiento
      </button>
    </div>
  );
}
