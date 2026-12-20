"use client";

import { useEffect, useState } from "react";

const urlB64ToUint8Array = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

type Status = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

export function PushSetup() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const ua = navigator.userAgent;
      const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (isIOS && !standalone) return setStatus("ios-install");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setStatus("unsupported");
      if (Notification.permission === "denied") return setStatus("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setStatus(sub && Notification.permission === "granted" ? "on" : "off");
    })();
  }, []);

  async function enable() {
    setBusy(true);
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setStatus(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlB64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
        }));
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error();
      setStatus("on");
      setMsg("¡Listo! Recibirás un aviso 5 minutos antes de cada toma.");
    } catch {
      setMsg("No se pudo activar. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const r = await fetch("/api/push/test", { method: "POST" });
    setMsg(r.ok ? "Enviamos una notificación de prueba." : "No se pudo enviar la prueba.");
    setBusy(false);
  }

  return (
    <div className="card">
      <h2 className="font-semibold text-slate-900">Recordatorios en este dispositivo</h2>
      {status === "loading" && <p className="text-sm text-slate-500">Comprobando…</p>}
      {status === "unsupported" && <p className="text-sm text-slate-600">Este navegador no admite notificaciones. Mantén la app abierta: te avisará dentro de la pantalla.</p>}
      {status === "ios-install" && (
        <p className="text-sm text-slate-700">
          En iPhone las notificaciones solo funcionan si instalas la app: toca <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>, ábrela desde el nuevo icono y vuelve aquí.
        </p>
      )}
      {status === "denied" && <p className="text-sm text-slate-700">Bloqueaste las notificaciones. Actívalas en los ajustes del navegador para este sitio.</p>}
      {status === "off" && (
        <button onClick={enable} disabled={busy} className="btn-primary mt-3 w-full">
          Activar recordatorios
        </button>
      )}
      {status === "on" && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-teal-700">✅ Activados</span>
          <button onClick={test} disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Enviar prueba</button>
        </div>
      )}
      {msg && <p className="mt-2 text-sm text-slate-700">{msg}</p>}
      <p className="mt-3 text-xs text-slate-500">
        Los avisos web pueden retrasarse si el teléfono está en ahorro de batería. No dependas solo de esta app para medicación crítica.
      </p>
    </div>
  );
}
