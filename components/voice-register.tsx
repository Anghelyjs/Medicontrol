"use client";

import { useState } from "react";
import Link from "next/link";
import { useSpeech } from "@/components/use-speech";
import { MedicationForm, type FormInitial, type TreatmentOption } from "@/components/medication-form";

type Result = { draft: { name: string; strength: string; dose_amount: number; dose_unit: string; times: string[] }; ambiguities: string[] };

export function VoiceRegister({ treatments }: { treatments: TreatmentOption[] }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [version, setVersion] = useState(0);

  async function interpret(t: string) {
    if (!t.trim()) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/parse-voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Error");
      setResult(j);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo interpretar");
    } finally {
      setBusy(false);
    }
  }

  const { supported, listening, interim, error: micError, start, stop } = useSpeech((t) => {
    setText(t);
    void interpret(t);
  });

  const initial: FormInitial | undefined = result ? { ...result.draft } : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col items-center gap-2">
        {supported ? (
          <button
            onClick={listening ? stop : start}
            aria-pressed={listening}
            className={`flex h-20 w-20 items-center justify-center rounded-full text-4xl text-white shadow ${listening ? "animate-pulse bg-red-600" : "bg-teal-600"}`}
          >
            🎤
          </button>
        ) : (
          <p className="text-sm text-slate-600">Tu navegador no tiene dictado por voz (prueba Chrome). Escribe la frase abajo; el teclado del móvil también tiene micrófono.</p>
        )}
        <p className="min-h-5 text-center text-sm text-slate-700">{listening ? (interim || "Escuchando…") : supported ? "Toca y di tu medicamento" : ""}</p>
        <p className="text-center text-xs text-slate-500">Ejemplo: «Ibuprofeno tres veces al día a las 6 am, 2 pm y 9 pm»</p>
        {micError && <p role="alert" className="text-sm text-red-700">{micError}</p>}
      </div>

      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && interpret(text)}
          placeholder="…o escribe la frase aquí"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base"
        />
        <button onClick={() => interpret(text)} disabled={busy || !text.trim()} className="btn-dark !px-4">
          {busy ? "…" : "Interpretar"}
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {result && (
        <>
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Entendí: «{text}»</p>
            <p>Revisa los datos antes de guardar.</p>
            {result.ambiguities.map((a, i) => <p key={i}>⚠️ {a}</p>)}
          </div>
          <MedicationForm key={version} initial={initial} treatments={treatments} source="voice" />
        </>
      )}
      <Link href="/medicamentos/nuevo" className="text-center text-sm font-medium text-teal-700 underline">Prefiero registrarlo manualmente</Link>
    </div>
  );
}
