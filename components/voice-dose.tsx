"use client";

import { useState, useTransition } from "react";
import { useSpeech } from "@/components/use-speech";
import { logDoseByVoice, undoVoiceDose, type VoiceDoseResult } from "@/app/(app)/hoy/voice-actions";

export function VoiceDose() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [res, setRes] = useState<VoiceDoseResult | null>(null);
  const [heard, setHeard] = useState("");
  const [pending, start] = useTransition();

  function run(t: string, medId?: string) {
    if (!t.trim()) return;
    setHeard(t);
    start(async () => setRes(await logDoseByVoice(t, medId)));
  }

  const { supported, listening, interim, error, start: listen, stop } = useSpeech((t) => {
    setText(t);
    run(t);
  });

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-secondary !border-teal-600 !text-teal-800">
        🎤 Registrar toma con la voz
      </button>
    );
  }

  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center gap-3">
        {supported && (
          <button
            onClick={listening ? stop : listen}
            aria-label={listening ? "Detener" : "Hablar"}
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-2xl text-white ${listening ? "animate-pulse bg-red-600" : "bg-teal-600"}`}
          >
            🎤
          </button>
        )}
        <p className="text-sm text-slate-700">
          {listening ? interim || "Escuchando…" : supported ? "Di: «ya tomé el ibuprofeno» o «me salté el omeprazol»" : "Escribe: «ya tomé el ibuprofeno»"}
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && run(text)}
          placeholder="ya tomé el…"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2"
        />
        <button onClick={() => run(text)} disabled={pending || !text.trim()} className="rounded-xl bg-slate-900 px-4 text-white disabled:opacity-50">
          {pending ? "…" : "Enviar"}
        </button>
      </div>

      {res && (
        <div role="status" className={`rounded-lg p-3 text-sm ${res.ok ? "bg-teal-50 text-teal-900" : "bg-amber-50 text-amber-900"}`}>
          {heard && <p className="mb-1 text-xs opacity-70">Escuché: «{heard}»</p>}
          <p className="font-semibold">{res.ok ? "✅ " : ""}{res.message}</p>
          {res.ok && (
            <button
              onClick={() => start(async () => { await undoVoiceDose(res.eventId, res.extra); setRes(null); })}
              className="mt-1 underline"
            >
              Deshacer
            </button>
          )}
          {!res.ok && res.candidates && (
            <div className="mt-2 flex flex-wrap gap-2">
              {res.candidates.map((c) => (
                <button key={c.id} onClick={() => run(heard, c.id)} className="rounded-lg border border-amber-400 bg-white px-3 py-1 font-medium">
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <button onClick={() => { setOpen(false); setRes(null); setText(""); }} className="self-end text-sm text-slate-600 underline">Cerrar</button>
    </div>
  );
}
