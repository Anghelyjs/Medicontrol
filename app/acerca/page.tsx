import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Acerca de · Medicontrol" };

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-0.5 py-3">
    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
    <dd className="font-semibold text-slate-900">{children}</dd>
  </div>
);

export default function AcercaPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-6">
      <Link href="/" className="text-sm font-semibold text-teal-700">← Volver</Link>

      <header className="flex flex-col items-center gap-2 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500 to-teal-700 text-4xl shadow-lg shadow-teal-700/30">💊</div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Medicontrol</h1>
        <p className="max-w-xs text-sm text-slate-600">
          Aplicación web para llevar el control de tus medicamentos, organizar tus tratamientos y recibir recordatorios de cada toma.
        </p>
      </header>

      <dl className="card divide-y divide-slate-100 !py-1">
        <Row label="Universidad">Universidad Nacional del Altiplano Puno</Row>
        <Row label="Carrera profesional">Ingeniería de Ciencia de Datos e Inteligencia Artificial</Row>
        <Row label="Desarrollado por">Anghely Britye Juarez Santander</Row>
      </dl>

      <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">
        Medicontrol es una ayuda de recordatorio e información general. <b>No reemplaza la consulta, el diagnóstico ni la indicación de tu médico o farmacéutico.</b>
      </p>

      <footer className="mt-auto pt-4 text-center text-xs text-slate-500">
        © 2026 Anghely Britye Juarez Santander. Derechos reservados.
      </footer>
    </main>
  );
}
