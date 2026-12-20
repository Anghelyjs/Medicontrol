"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type Ctor = new () => Rec;

const getCtor = (): Ctor | null =>
  typeof window === "undefined" ? null : ((window as unknown as { SpeechRecognition?: Ctor }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: Ctor }).webkitSpeechRecognition ?? null);

const canRecord = () => typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

const ERRORS: Record<string, string> = {
  "not-allowed": "Permiso de micrófono denegado. Actívalo en el navegador o escribe la frase.",
  "service-not-allowed": "El dictado no está permitido en este navegador.",
  "no-speech": "No te escuché. Intenta de nuevo.",
  "audio-capture": "No se encontró micrófono.",
  network: "El dictado del navegador no está disponible.",
};
// Errores del servicio de dictado del navegador tras los cuales conviene grabar y transcribir en el servidor
const FALLBACK_ON = new Set(["network", "service-not-allowed", "language-not-supported"]);
const MAX_RECORD_MS = 20_000;
const SILENCE_MS = 1400;
const IDLE_MS = 2200;
const NO_SPEECH_MS = 6000;

/**
 * Dictado en español. Usa la Web Speech API (Chrome/Edge/Android) y, si no existe o falla
 * (Brave, Firefox, Safari, VPN…), graba el audio y lo transcribe en el servidor (/api/transcribe).
 */
export function useSpeech(onFinal: (text: string) => void, lang = "es-PE") {
  const hasNative = useSyncExternalStore(() => () => {}, () => getCtor() !== null, () => false);
  const hasRecorder = useSyncExternalStore(() => () => {}, canRecord, () => false);
  const supported = hasNative || hasRecorder;

  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recRef = useRef<Rec | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const preferRecorder = useRef(false);
  const cb = useRef(onFinal);
  useEffect(() => { cb.current = onFinal; });

  const record = useCallback(async () => {
    setError("");
    setInterim("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(ERRORS["not-allowed"]);
      return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m));
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    const chunks: BlobPart[] = [];
    let vad: ReturnType<typeof setInterval> | undefined;
    let ctx: AudioContext | undefined;
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      clearInterval(vad);
      clearTimeout(hardStop);
      void ctx?.close();
      stream.getTracks().forEach((t) => t.stop());
      setListening(false);
      const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
      if (!heard || blob.size < 500) return setError("No te escuché. Acércate al micrófono e intenta de nuevo.");
      setInterim("Transcribiendo…");
      try {
        const fd = new FormData();
        fd.append("audio", blob, "voz");
        const res = await fetch("/api/transcribe", { method: "POST", body: fd });
        const j = await res.json();
        setInterim("");
        if (!res.ok) return setError(j.error ?? "No se pudo transcribir.");
        cb.current(j.text);
      } catch {
        setInterim("");
        setError("No se pudo transcribir. Escribe la frase.");
      }
    };
    const hardStop = setTimeout(() => mr.state === "recording" && mr.stop(), MAX_RECORD_MS);

    // Detección de silencio: se detiene sola ~1.4 s después de que terminas de hablar
    let heard = false;
    try {
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const t0 = Date.now();
      let floor = 0;
      let lastVoice = t0;
      vad = setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / buf.length);
        const now = Date.now();
        if (now - t0 < 400) { floor = Math.max(floor, rms); return; } // ruido de fondo
        if (rms > Math.max(0.02, floor * 2.5)) { heard = true; lastVoice = now; }
        if (heard && now - lastVoice > SILENCE_MS && mr.state === "recording") mr.stop();
        if (!heard && now - t0 > NO_SPEECH_MS && mr.state === "recording") mr.stop();
      }, 100);
    } catch {
      heard = true; // sin análisis de audio: el usuario detiene manualmente
    }
    mediaRef.current = mr;
    mr.start(250);
    setListening(true);
    setInterim("Habla ahora… (se detiene sola al terminar)");
  }, []);

  const start = useCallback(() => {
    const C = getCtor();
    if (!C || preferRecorder.current) {
      if (canRecord()) void record();
      return;
    }
    setError("");
    setInterim("");
    const rec = new C();
    rec.lang = lang;
    rec.interimResults = true;
    // En Android, continuous=true repite texto; ahí se mantiene el modo corto.
    rec.continuous = !/Android/i.test(navigator.userAgent);
    rec.maxAlternatives = 1;
    let finalText = "";
    let failed = false;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const arm = (ms: number) => {
      clearTimeout(idle);
      idle = setTimeout(() => rec.stop(), ms); // corta tras una pausa larga, no tras la primera
    };
    arm(7000);
    rec.onresult = (e) => {
      let fin = "";
      let live = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += r[0].transcript + " ";
        else live += r[0].transcript;
      }
      finalText = fin; // se reconstruye en cada evento: sin duplicados
      setInterim((fin + live).trim());
      arm(IDLE_MS);
    };
    rec.onerror = (e) => {
      failed = true;
      clearTimeout(idle);
      if (FALLBACK_ON.has(e.error) && canRecord()) {
        preferRecorder.current = true; // recordar para los siguientes intentos
        void record();
      } else {
        setError(ERRORS[e.error] ?? "No se pudo usar el micrófono.");
      }
    };
    rec.onend = () => {
      clearTimeout(idle);
      if (!failed) setListening(false);
      if (finalText.trim()) cb.current(finalText.trim());
    };
    recRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  }, [lang, record]);

  const stop = useCallback(() => {
    if (mediaRef.current?.state === "recording") mediaRef.current.stop();
    else recRef.current?.stop();
  }, []);

  return { supported, listening, interim, error, start, stop };
}
