import { PrescriptionScanner } from "@/components/prescription-scanner";
import { requireUser } from "@/lib/auth";
import { listPickableTreatments } from "@/lib/treatments/data";

export default async function CamaraPage() {
  const { supabase, user } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const treatments = await listPickableTreatments(supabase, prof?.timezone ?? "America/Lima");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-slate-900">Registrar con foto</h1>
      <PrescriptionScanner treatments={treatments} />
    </section>
  );
}
