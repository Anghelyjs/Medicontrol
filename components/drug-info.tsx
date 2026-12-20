"use client";

import { useState } from "react";

type Data = {
  uso: string; contraindicaciones: string[]; efectos_comunes: string[]; efectos_graves: string[]; interacciones: string[];
  medicamento_referencia?: string;
};
type Item = { ingredient: string; data: Data; source: { name: string; url?: string | null } };
type State =
  | { s: "idle" }
  | { s: "loading" }
  | { s: "ok"; items: Item[]; interpreted: string[] | null; fetched_at: string }
  | { s: "not_found" }
  | { s: "error"; message: string };

const Block = ({ title, items, tone }: { title: string; items: string[]; tone?: "warn" }) =>
  items.length ? (
    <div>
      <h4 className={`text-sm font-semibold ${tone === "warn" ? "text-red-700" : "text-slate-800"}`}>{title}</h4>
      <ul className="ml-4 list-disc text-sm text-slate-700">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  ) : null;

export function DrugInfo({ name }: { name: string }) {
  const [st, setSt] = useState<State>({ s: "idle" });
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [searched, setSearched] = useState(name);

  async function load(q: string) {
    setSt({ s: "loading" });
    setSearched(q);
    try {
      const res = await fetch(`/api/drug-info?q=${encodeURIComponent(q)}`);
      const j = await res.json();
      if (j.status === "ok") setSt({ s: "ok", items: j.items, interpreted: j.interpreted, fetched_at: j.fetched_at });
      else if (j.status === "not_found") setSt({ s: "not_found" });
      else setSt({ s: "error", message: j.message ?? j.error ?? "No disponible" });
    } catch {
      setSt({ s: "error", message: "Sin conexión. Intenta de nuevo." });
    }
  }

  function toggle() {
    setOpen(!open);
    if (st.s === "idle") void load(name);
  }

  return (
    <div className="mt-2">
      <button onClick={toggle} className="btn-secondary btn-sm w-full !border-teal-600 !text-teal-800">
        ℹ️ {open ? "Ocultar información" : "Información del medicamento"}
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3 rounded-xl bg-slate-50 p-3">
          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
            Información general y educativa. <b>No reemplaza la consulta con tu médico o farmacéutico.</b> No cambies ni suspendas tu
            tratamiento sin consultar. En una emergencia llama al 106 (SAMU) o acude a un centro de salud.
          </p>
          <a
            href="https://www.digemid.minsa.gob.pe/webDigemid/registro-sanitario/productos-farmaceuticos/"
            target="_blank" rel="noreferrer"
            className="text-xs font-semibold text-teal-700 underline"
          >
            🇵🇪 Verificar el registro sanitario en DIGEMID (web oficial)
          </a>
          {st.s === "loading" && <p className="text-sm text-slate-600">Buscando información oficial de «{searched}»… (puede tardar unos segundos)</p>}
          {st.s === "not_found" && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-slate-700">No encontramos información oficial para «{searched}».</p>
              <p className="text-sm text-slate-700">
                Si conoces el <b>principio activo</b> (aparece en la caja, p. ej. «naproxeno»), búscalo así:
              </p>
              <div className="flex gap-2">
                <input
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && manual.trim().length > 1 && load(manual.trim())}
                  placeholder="Principio activo"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button onClick={() => load(manual.trim())} disabled={manual.trim().length < 2} className="rounded-lg bg-slate-900 px-3 text-sm text-white disabled:opacity-50">
                  Buscar
                </button>
              </div>
            </div>
          )}
          {st.s === "error" && <p className="text-sm text-red-700">{st.message}</p>}
          {st.s === "ok" && (
            <>
              {st.interpreted && (
                <p className="rounded-lg bg-sky-50 p-2 text-xs text-sky-900">
                  «{searched}» no figura con ese nombre en los registros oficiales. Identificamos automáticamente su principio activo como{" "}
                  <b>{st.interpreted.join(", ")}</b>. <b>Confírmalo en la caja o con tu farmacéutico</b> antes de basarte en esta información.
                </p>
              )}
              {st.items.map((it, n) => (
                <div key={n} className="flex flex-col gap-3 border-t border-slate-200 pt-3 first:border-0 first:pt-0">
                  {(st.items.length > 1 || st.interpreted) && <h3 className="font-semibold capitalize text-teal-800">{it.ingredient}</h3>}
                  {it.data.uso && (
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800">Para qué se usa</h4>
                      <p className="text-sm text-slate-700">{it.data.uso}</p>
                    </div>
                  )}
                  <Block title="No debe tomarse si…" items={it.data.contraindicaciones} />
                  <Block title="Efectos secundarios frecuentes" items={it.data.efectos_comunes} />
                  <Block title="Busca ayuda médica si…" items={it.data.efectos_graves} tone="warn" />
                  <Block title="Interacciones comunes" items={it.data.interacciones} />
                  <p className="text-xs text-slate-500">
                    Fuente:{" "}
                    {it.source.url ? <a href={it.source.url} target="_blank" rel="noreferrer" className="underline">{it.source.name}</a> : it.source.name}
                    {it.data.medicamento_referencia ? ` · prospecto de «${it.data.medicamento_referencia}»` : ""}
                  </p>
                </div>
              ))}
              <p className="text-xs text-slate-500">
                Consultado el {new Date(st.fetched_at).toLocaleDateString("es-PE")}. Resumen generado por IA a partir de prospectos oficiales
                de otros países (España o EE. UU.); pueden existir diferencias con el producto que usas en Perú.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
