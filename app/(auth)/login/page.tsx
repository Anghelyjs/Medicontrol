"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { login, signup, type AuthState } from "./actions";

const inputCls = "input";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === "login" ? login : signup,
    {},
  );
  const tzRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tzRef.current) tzRef.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }, [mode]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
      <header className="text-center">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500 to-teal-700 text-4xl shadow-lg shadow-teal-700/30">💊</div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Medicontrol</h1>
        <p className="text-slate-600">Tus medicamentos, siempre a tiempo.</p>
      </header>

      <form action={action} className="card flex flex-col gap-3 !p-5" key={mode}>
        {mode === "signup" && (
          <input name="full_name" placeholder="Tu nombre" autoComplete="name" className={inputCls} />
        )}
        <input name="email" type="email" required placeholder="Correo" autoComplete="email" className={inputCls} />
        <input
          name="password"
          type="password"
          required
          minLength={10}
          placeholder="Contraseña (mín. 10 caracteres)"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          className={inputCls}
        />
        {mode === "signup" && (
          <>
            <input ref={tzRef} type="hidden" name="timezone" defaultValue="America/Lima" />
            <label className="flex gap-3 text-sm text-slate-700">
              <input type="checkbox" name="consent" className="mt-1 h-5 w-5 shrink-0 accent-teal-600" />
              <span>
                Autorizo de forma expresa el tratamiento de mis datos de salud (medicamentos y tomas) para
                el funcionamiento de esta aplicación, conforme a la Ley 29733. Podré exportarlos o eliminarlos en
                cualquier momento.
              </span>
            </label>
          </>
        )}
        {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        {state.info && <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800">{state.info}</p>}
        <button
          disabled={pending}
          className="btn-primary"
        >
          {pending ? "Un momento…" : mode === "login" ? "Iniciar sesión" : "Crear cuenta"}
        </button>
      </form>

      <button
        onClick={() => setMode(mode === "login" ? "signup" : "login")}
        className="text-sm font-medium text-teal-700 underline"
      >
        {mode === "login" ? "¿No tienes cuenta? Regístrate" : "¿Ya tienes cuenta? Inicia sesión"}
      </button>

      <p className="text-center text-xs text-slate-500">
        Medicontrol es una ayuda de recordatorio. No reemplaza la indicación de tu médico.
      </p>
      <p className="text-center text-xs text-slate-500">
        <Link href="/acerca" className="font-semibold text-teal-700 underline">Acerca de Medicontrol</Link>
        <span className="block">© 2026 · Derechos reservados</span>
      </p>
    </main>
  );
}
