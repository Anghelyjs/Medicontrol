"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Respaldo cuando el push no llega: refresca "Hoy" cada minuto y muestra un banner si hay tomas vencidas. */
export function InAppReminders() {
  const router = useRouter();
  const [due, setDue] = useState(0);

  useEffect(() => {
    const tick = () => {
      router.refresh();
      setDue(document.querySelectorAll("[data-overdue='true']").length);
    };
    const id = setInterval(tick, 60_000);
    const t = setTimeout(() => setDue(document.querySelectorAll("[data-overdue='true']").length), 1500);
    return () => { clearInterval(id); clearTimeout(t); };
  }, [router]);

  if (!due) return null;
  return (
    <div role="status" className="sticky top-0 z-20 bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-white">
      Tienes {due} toma{due > 1 ? "s" : ""} pendiente{due > 1 ? "s" : ""}
    </div>
  );
}
