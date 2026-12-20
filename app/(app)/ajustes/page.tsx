import { requireUser } from "@/lib/auth";
import { PushSetup } from "@/components/push-setup";
import { DeleteAccount } from "@/components/delete-account";
import Link from "next/link";
import { updateProfile } from "./actions";

export const dynamic = "force-dynamic";

export default async function AjustesPage() {
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("full_name, timezone").eq("id", user.id).single();
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-slate-900">Ajustes</h1>
      <PushSetup />
      <form action={updateProfile} className="card flex flex-col gap-3">
        <h2 className="font-semibold text-slate-900">Perfil</h2>
        <input name="full_name" defaultValue={p?.full_name ?? ""} placeholder="Tu nombre" className="input" />
        <label className="text-sm text-slate-600">
          Zona horaria (IANA)
          <input name="timezone" defaultValue={p?.timezone ?? "America/Lima"} className="input mt-1" />
        </label>
        <button className="btn-dark">Guardar</button>
      </form>
      <div className="card flex flex-col gap-3">
        <h2 className="font-semibold text-slate-900">Mis datos</h2>
        <a href="/api/export" className="btn-secondary">Descargar mis datos (JSON)</a>
        <DeleteAccount />
        <form action="/auth/signout" method="post">
          <button className="btn-secondary w-full">Cerrar sesión</button>
        </form>
      </div>
      <Link href="/acerca" className="card flex items-center justify-between font-semibold text-slate-800">
        <span>ℹ️ Acerca de Medicontrol</span>
        <span className="text-slate-400">›</span>
      </Link>
      <p className="pb-2 text-center text-xs text-slate-400">© 2026 · Derechos reservados</p>
    </section>
  );
}
