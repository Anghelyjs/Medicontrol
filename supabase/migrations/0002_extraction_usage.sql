create table public.extraction_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index extraction_usage_user_idx on public.extraction_usage (user_id, created_at desc);
alter table public.extraction_usage enable row level security;
create policy extraction_usage_select on public.extraction_usage for select using (user_id = (select auth.uid()));
create policy extraction_usage_insert on public.extraction_usage for insert with check (user_id = (select auth.uid()));
