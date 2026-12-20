import { VoiceRegister } from "@/components/voice-register";
import { requireUser } from "@/lib/auth";
import { listPickableTreatments } from "@/lib/treatments/data";

export default async function VozPage() {
  const { supabase, user } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const treatments = await listPickableTreatments(supabase, prof?.timezone ?? "America/Lima");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-slate-900">Registrar por voz</h1>
      <VoiceRegister treatments={treatments} />
    </section>
  );
}
