-- Tratamientos: agrupan los medicamentos de una misma receta/consulta (gripe, otitis, etc.).
-- Las fechas de inicio/fin y el progreso se calculan a partir de los medicamentos.
create table public.treatments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  doctor_name text,
  source text check (source in ('camera','voice','manual')),
  created_at timestamptz not null default now()
);
create index treatments_user_idx on public.treatments (user_id);
alter table public.treatments enable row level security;
create policy treatments_own on public.treatments for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Al borrar un tratamiento desde la app se borran también sus medicamentos; si se borra solo la fila, quedan "sin tratamiento".
alter table public.medications
  add column treatment_id uuid references public.treatments(id) on delete set null;
create index medications_treatment_idx on public.medications (treatment_id);

-- Un medicamento solo puede apuntar a un tratamiento propio
drop policy medications_own on public.medications;
create policy medications_own on public.medications for all
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (treatment_id is null or exists (
      select 1 from public.treatments t where t.id = treatment_id and t.user_id = (select auth.uid())))
  );
