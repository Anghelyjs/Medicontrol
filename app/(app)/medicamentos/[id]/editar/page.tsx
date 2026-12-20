import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { MedicationForm } from "@/components/medication-form";
import { listPickableTreatments } from "@/lib/treatments/data";

export const dynamic = "force-dynamic";

export default async function EditarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const pickable = await listPickableTreatments(supabase, prof?.timezone ?? "America/Lima");
  const { data: m } = await supabase
    .from("medications")
    .select("id, treatment_id, name, strength, form, quantity_dispensed, instructions, end_date, schedules(times_local, dose_amount, dose_unit)")
    .eq("id", id)
    .single();
  if (!m) notFound();
  const treatments = [...pickable];
  if (m.treatment_id && !treatments.some((t) => t.id === m.treatment_id)) {
    const { data: cur } = await supabase.from("treatments").select("id, name").eq("id", m.treatment_id).single();
    if (cur) treatments.push(cur);
  }
  const s = (m.schedules as unknown as { times_local: string[]; dose_amount: number; dose_unit: string }[])?.[0];

  return (
    <section className="flex flex-col gap-4">
      <Link href="/medicamentos" className="text-sm font-medium text-teal-700">← Volver</Link>
      <h1 className="text-2xl font-bold text-slate-900">Editar medicamento</h1>
      <p className="text-sm text-slate-600">Los cambios de horario se aplican a las tomas futuras. Lo que ya registraste no se modifica.</p>
      <MedicationForm
        editId={m.id}
        treatments={treatments}
        initial={{
          treatment_id: m.treatment_id, name: m.name, strength: m.strength ?? "", form: m.form ?? "", quantity: m.quantity_dispensed ?? undefined,
          instructions: m.instructions ?? "", end_date: m.end_date ?? "",
          dose_amount: s?.dose_amount, dose_unit: s?.dose_unit, times: s?.times_local.map((t) => t.slice(0, 5)),
        }}
      />
    </section>
  );
}
