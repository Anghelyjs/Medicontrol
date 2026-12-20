import Link from "next/link";
import { MedicationForm } from "@/components/medication-form";
import { requireUser } from "@/lib/auth";
import { listPickableTreatments } from "@/lib/treatments/data";

const WAYS = [
  { href: "/medicamentos/nuevo/camara", icon: "📷", title: "Foto de receta", sub: "La leemos por ti" },
  { href: "/medicamentos/nuevo/voz", icon: "🎤", title: "Dictar", sub: "Dilo en voz alta" },
];

export default async function NuevoPage() {
  const { supabase, user } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const treatments = await listPickableTreatments(supabase, prof?.timezone ?? "America/Lima");
  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Nuevo medicamento</h1>
        <p className="text-sm text-slate-500">Elige cómo quieres registrarlo.</p>
      </header>
      <div className="grid grid-cols-2 gap-3">
        {WAYS.map((w) => (
          <Link key={w.href} href={w.href} className="card flex flex-col items-center gap-1 py-5 text-center transition active:scale-[.98]">
            <span className="text-4xl">{w.icon}</span>
            <span className="font-bold text-slate-900">{w.title}</span>
            <span className="text-xs text-slate-500">{w.sub}</span>
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> o escríbelo <span className="h-px flex-1 bg-slate-200" />
      </div>
      <MedicationForm treatments={treatments} />
    </section>
  );
}
