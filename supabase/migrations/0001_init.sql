-- Medicontrol: esquema inicial con RLS en todas las tablas.
-- Ejecutar en Supabase (SQL Editor) o con `supabase db push`.

-- ───────── Tablas ─────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  timezone text not null default 'America/Lima',
  locale text not null default 'es-PE',
  consent_at timestamptz,
  consent_version text,
  email_reminders boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  strength text,
  form text,
  quantity_dispensed int check (quantity_dispensed is null or quantity_dispensed >= 0),
  quantity_remaining int check (quantity_remaining is null or quantity_remaining >= 0),
  instructions text,
  start_date date not null default current_date,
  end_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index medications_user_idx on public.medications (user_id);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null references public.medications(id) on delete cascade,
  times_local time[] not null check (cardinality(times_local) between 1 and 12),
  dose_amount numeric,
  dose_unit text,
  timezone text not null,
  notify_minutes_before int not null default 5 check (notify_minutes_before between 0 and 120),
  created_at timestamptz not null default now()
);
create index schedules_user_idx on public.schedules (user_id);
create index schedules_med_idx on public.schedules (medication_id);

create table public.dose_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null references public.medications(id) on delete cascade,
  schedule_id uuid references public.schedules(id) on delete cascade,
  scheduled_at timestamptz not null,
  notify_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending','taken','skipped','missed')),
  taken_at timestamptz,
  taken_via text check (taken_via in ('button','voice')),
  notified_at timestamptz,
  notify_attempts int not null default 0,
  created_at timestamptz not null default now(),
  unique (schedule_id, scheduled_at)
);
create index dose_events_due_idx on public.dose_events (notify_at)
  where status = 'pending' and notified_at is null;
create index dose_events_user_time_idx on public.dose_events (user_id, scheduled_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  disabled_at timestamptz
);
create index push_subs_user_idx on public.push_subscriptions (user_id);

-- ───────── RLS ─────────
alter table public.profiles           enable row level security;
alter table public.medications        enable row level security;
alter table public.schedules          enable row level security;
alter table public.dose_events        enable row level security;
alter table public.push_subscriptions enable row level security;

create policy profiles_own on public.profiles for all
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy medications_own on public.medications for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy schedules_own on public.schedules for all
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.medications m
                where m.id = medication_id and m.user_id = (select auth.uid()))
  );

create policy dose_events_own on public.dose_events for all
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.medications m
                where m.id = medication_id and m.user_id = (select auth.uid()))
  );

create policy push_subs_own on public.push_subscriptions for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ───────── Perfil automático al registrarse ─────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, timezone, consent_at, consent_version)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    coalesce(new.raw_user_meta_data ->> 'timezone', 'America/Lima'),
    case when (new.raw_user_meta_data ->> 'consent') = 'true' then now() end,
    new.raw_user_meta_data ->> 'consent_version'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── Despacho atómico de recordatorios ─────────
-- Reclama eventos vencidos con SKIP LOCKED para que dos ejecuciones no dupliquen avisos.
-- Solo service_role puede ejecutarla.
create or replace function public.claim_due_events(max_rows int default 200)
returns setof public.dose_events
language sql security definer set search_path = public as $$
  update public.dose_events
     set notified_at = now(), notify_attempts = notify_attempts + 1
   where id in (
     select id from public.dose_events
      where status = 'pending' and notified_at is null
        and notify_at <= now()
        and scheduled_at > now() - interval '30 minutes'
      order by notify_at
      limit max_rows
      for update skip locked)
  returning *;
$$;
revoke all on function public.claim_due_events(int) from public, anon, authenticated;
grant execute on function public.claim_due_events(int) to service_role;

-- Marca como omitidas las tomas pendientes con más de 2 h de retraso.
create or replace function public.mark_missed_events()
returns int language sql security definer set search_path = public as $$
  with u as (
    update public.dose_events set status = 'missed'
     where status = 'pending' and scheduled_at < now() - interval '2 hours'
    returning 1)
  select count(*)::int from u;
$$;
revoke all on function public.mark_missed_events() from public, anon, authenticated;
grant execute on function public.mark_missed_events() to service_role;
