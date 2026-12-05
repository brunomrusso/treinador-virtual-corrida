-- Histórico de provas do atleta (independe do plano: continua ao trocar ou refazer o plano).
create table if not exists public.race_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  name text not null,
  city text,
  country text,
  mode text not null default 'road' check (mode in ('road', 'trail')),
  km numeric(6,2) not null check (km > 0),
  dplus int not null default 0,
  time_sec int check (time_sec > 0),
  position text,
  note text,
  strava_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists race_results_user_date_idx on public.race_results (user_id, date);
alter table public.race_results enable row level security;
drop policy if exists "own results" on public.race_results;
create policy "own results" on public.race_results for all using (user_id = auth.uid()) with check (user_id = auth.uid());
