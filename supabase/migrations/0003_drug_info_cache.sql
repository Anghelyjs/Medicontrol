-- Caché de información de medicamentos (datos públicos). Lectura: usuarios autenticados.
-- Escritura: solo service_role (la hace el servidor).
create table public.drug_info_cache (
  query_key text primary key,
  payload jsonb not null,
  source_name text not null,
  source_url text,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.drug_info_cache enable row level security;
create policy drug_cache_read on public.drug_info_cache for select to authenticated using (true);
