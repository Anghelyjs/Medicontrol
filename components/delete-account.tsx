"use client";

import { deleteAccount } from "@/app/(app)/ajustes/actions";

export function DeleteAccount() {
  return (
    <button
      onClick={() => confirm("Se eliminará tu cuenta y TODOS tus datos de forma permanente. ¿Continuar?") && deleteAccount()}
      className="btn-danger"
    >
      Eliminar mi cuenta y datos
    </button>
  );
}
