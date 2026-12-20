"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createMedications, type FormState } from "@/app/(app)/medicamentos/actions";
import type { MedicationDraft } from "@/lib/schemas/extraction";
import { TreatmentPicker } from "@/components/treatment-picker";
import type { TreatmentOption } from "@/components/medication-form";

const inputBase = "w-full rounded-lg border px-3 py-2 text-base text-slate-900 outline-none focus:ring-2 focus:ring-teal-600/30";
const cls = (low: boolean) => `${inputBase} ${low ? "border-amber-400 bg-amber-50" : "border-slate-300 bg-white"}`;

async function shrink(file: Blob, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej()), "image/jpeg", 0.8));
}

type Phase = "capture" | "reading" | "review";

export function PrescriptionScanner({ treatments }: { treatments: TreatmentOption[] }) {
  const [phase, setPhase] = useState<Phase>("capture");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<MedicationDraft[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [tName, setTName] = useState("");
  const [doctor, setDoctor] = useState("");
  const [live, setLive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, action, saving] = useActionState<FormState, FormData>(createMedications, {});

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLive(false);
  };
  useEffect(() => stopCamera, []);

  async function startCamera() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) return fileRef.current?.click();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      streamRef.current = stream;
      setLive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setError("No pudimos usar la cámara (¿permiso denegado?). Puedes elegir una foto de tu galería.");
      fileRef.current?.click();
    }
  }

  async function snap() {
    const v = videoRef.current!;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    stopCamera();
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
    await analyze(blob);
  }

  async function analyze(blob: Blob) {
    setPhase("reading");
    setError("");
    try {
      const small = await shrink(blob);
      setPreview(URL.createObjectURL(small));
      const fd = new FormData();
      fd.append("image", small, "receta.jpg");
      const res = await fetch("/api/extract-prescription", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Error");
      if (!j.is_prescription || !j.drafts.length) {
        setError("No parece una receta legible. Toma otra foto con buena luz, o usa el registro manual.");
        return setPhase("capture");
      }
      setDrafts(j.drafts);
      setWarnings(j.warnings ?? []);
      setTName(j.diagnosis ? String(j.diagnosis).replace(/^./, (c: string) => c.toUpperCase()).slice(0, 80) : `Receta del ${new Date().toLocaleDateString("es-PE", { day: "numeric", month: "short" })}`);
      setDoctor(j.doctor ?? "");
      setPhase("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos leer la receta");
      setPhase("capture");
    }
  }

  const update = (i: number, patch: Partial<MedicationDraft>) =>
    setDrafts((d) => d.map((m, j) => (j === i ? { ...m, ...patch, low: m.low.filter((k) => !(k in patch)) } : m)));

  if (phase === "reading") {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && <img src={preview} alt="Receta" className="max-h-48 rounded-xl" />}
        <p className="font-semibold text-slate-800">Leyendo tu receta…</p>
        <p className="text-sm text-slate-500">Puede tardar unos segundos.</p>
      </div>
    );
  }

  if (phase === "review") {
    return (
      <form action={action} className="flex flex-col gap-4">
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Revisa cada dato con tu receta. Los campos en <b>ámbar</b> no se leyeron con seguridad o son sugerencias.
        </p>
        {preview && (
          <details className="rounded-lg border border-slate-200 bg-white p-2">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">Ver foto de la receta</summary>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Receta" className="mt-2 w-full rounded" />
          </details>
        )}
        <input type="hidden" name="doctor" value={doctor} />
        <TreatmentPicker treatments={treatments} defaultName={tName} />
        {warnings.map((w, i) => <p key={i} className="text-sm text-slate-600">⚠️ {w}</p>)}

        {drafts.map((m, i) => (
          <fieldset key={i} className="card flex flex-col gap-2">
            <legend className="px-1 text-sm font-semibold text-teal-700">Medicamento {i + 1}</legend>
            <input value={m.name} onChange={(e) => update(i, { name: e.target.value })} placeholder="Nombre" className={cls(m.low.includes("name"))} />
            <div className="grid grid-cols-2 gap-2">
              <input value={m.strength} onChange={(e) => update(i, { strength: e.target.value })} placeholder="Concentración" className={cls(m.low.includes("strength"))} />
              <input value={m.form} onChange={(e) => update(i, { form: e.target.value })} placeholder="Presentación" className={cls(false)} />
              <input value={m.dose_amount} onChange={(e) => update(i, { dose_amount: e.target.value })} type="number" step="0.25" placeholder="Dosis" className={cls(m.low.includes("dose_amount"))} />
              <input value={m.dose_unit} onChange={(e) => update(i, { dose_unit: e.target.value })} placeholder="Unidad" className={cls(m.low.includes("dose_unit"))} />
              <input value={m.quantity} onChange={(e) => update(i, { quantity: e.target.value })} type="number" placeholder="Cantidad entregada" className={cls(m.low.includes("quantity"))} />
              <input value={m.duration_days} onChange={(e) => update(i, { duration_days: e.target.value })} type="number" placeholder="Días" className={cls(false)} />
            </div>
            <p className="text-xs font-medium text-slate-600">Horarios{m.low.includes("times") && " (sugeridos: confírmalos)"}</p>
            <div className="flex flex-wrap gap-2">
              {m.times.map((t, k) => (
                <span key={k} className="flex items-center gap-1">
                  <input
                    type="time"
                    value={t}
                    onChange={(e) => update(i, { times: m.times.map((x, y) => (y === k ? e.target.value : x)) })}
                    className={`${cls(m.low.includes("times"))} !w-auto`}
                  />
                  {m.times.length > 1 && (
                    <button type="button" aria-label="Quitar" onClick={() => update(i, { times: m.times.filter((_, y) => y !== k) })} className="px-1 text-slate-500">✕</button>
                  )}
                </span>
              ))}
              <button type="button" onClick={() => update(i, { times: [...m.times, "12:00"] })} className="text-sm font-medium text-teal-700 underline">+ hora</button>
            </div>
            <input value={m.instructions} onChange={(e) => update(i, { instructions: e.target.value })} placeholder="Indicaciones" className={cls(false)} />
            <button type="button" onClick={() => setDrafts(drafts.filter((_, j) => j !== i))} className="self-start text-sm text-red-700 underline">Quitar este medicamento</button>
          </fieldset>
        ))}

        <input type="hidden" name="payload" value={JSON.stringify(drafts.map((m) => ({ ...m, low: undefined })))} />
        <label className="flex gap-3 text-sm text-slate-800">
          <input type="checkbox" name="reviewed" className="mt-0.5 h-5 w-5 accent-teal-600" />
          Revisé los datos y coinciden con mi receta.
        </label>
        {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        <button disabled={saving || !drafts.length} className="btn-primary">
          {saving ? "Guardando…" : "Guardar y programar recordatorios"}
        </button>
        <button type="button" onClick={() => { setPhase("capture"); setDrafts([]); }} className="text-sm text-slate-600 underline">Tomar otra foto</button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {live ? (
        <>
          <video ref={videoRef} playsInline muted className="aspect-[3/4] w-full rounded-2xl bg-black object-cover" />
          <p className="text-center text-sm text-slate-600">Encuadra la receta completa, con buena luz y sin sombras.</p>
          <button onClick={snap} className="btn-primary !py-4 !text-lg">📸 Tomar foto</button>
          <button onClick={stopCamera} className="text-sm text-slate-600 underline">Cancelar</button>
        </>
      ) : (
        <>
          <button onClick={startCamera} className="btn-primary !py-4 !text-lg">📷 Abrir cámara</button>
          <button onClick={() => fileRef.current?.click()} className="btn-secondary">Elegir una foto</button>
        </>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => e.target.files?.[0] && analyze(e.target.files[0])}
      />
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <p className="text-xs text-slate-500">
        La foto se envía a un servicio de IA solo para leer los datos; no se guarda en nuestros servidores. Siempre podrás corregir el resultado.
      </p>
      <Link href="/medicamentos/nuevo" className="text-center text-sm font-medium text-teal-700 underline">Prefiero registrarlo manualmente</Link>
    </div>
  );
}
