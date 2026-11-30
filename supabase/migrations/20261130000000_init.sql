-- Treinador Virtual de Corrida — schema inicial
-- Cada linha pertence a um usuário (user_id) e o Row Level Security garante
-- que um atleta só lê e altera os próprios dados.

create extension if not exists pgcrypto;

-- ---------- Perfil de conta ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  role text not null default 'athlete' check (role in ('athlete', 'coach', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Plano (um ciclo de treino até uma prova) ----------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  athlete_profile jsonb not null,          -- AthleteProfile (histórico, objetivo, rotina)
  race_name text,
  race_date date not null,
  mode text not null check (mode in ('road', 'trail')),
  plan_start date not null,
  revision int not null default 0,
  evaluated date[] not null default '{}',  -- semanas já avaliadas pela readaptação
  injury jsonb,                            -- lesão ativa (ou null)
  warnings text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index plans_one_active_per_user on public.plans (user_id) where status = 'active';
create index plans_user_idx on public.plans (user_id, created_at desc);

create table public.plan_weeks (
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  idx int not null,
  start_date date not null,
  phase smallint not null check (phase between 0 and 3),
  target_km numeric(6,1) not null,
  planned_km numeric(6,1) not null,
  dplus int not null default 0,
  recovery boolean not null default false,
  paused boolean not null default false,
  primary key (plan_id, idx)
);

create table public.sessions (
  plan_id uuid not null references public.plans (id) on delete cascade,
  id text not null,                         -- id gerado pelo motor (estável entre revisões)
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  type text not null check (type in ('easy', 'quality', 'long', 'race')),
  hard boolean not null default false,
  title text not null,
  km numeric(6,1) not null,
  dplus int not null default 0,
  steps jsonb not null default '[]',
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  real_km numeric(6,1),
  rpe smallint check (rpe between 1 and 10),
  moved boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (plan_id, id)
);
create index sessions_user_date_idx on public.sessions (user_id, date);

create table public.plan_events (
  id bigint generated always as identity primary key,
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('created', 'adapted', 'injury', 'info')),
  text text not null,
  seq int not null,                         -- ordem no log (0 = mais recente)
  created_at timestamptz not null default now()
);
create index plan_events_plan_idx on public.plan_events (plan_id, seq);

-- Histórico de lesões (para análise e para o treinador humano no futuro)
create table public.injuries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid references public.plans (id) on delete set null,
  severity text not null check (severity in ('leve', 'moderada', 'grave')),
  days int not null,
  area text,
  start_date date not null,
  return_date date not null,
  created_at timestamptz not null default now()
);

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.plan_weeks enable row level security;
alter table public.sessions enable row level security;
alter table public.plan_events enable row level security;
alter table public.injuries enable row level security;

create policy "own profile" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy "own plans" on public.plans for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own weeks" on public.plan_weeks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own sessions" on public.sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own events" on public.plan_events for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own injuries" on public.injuries for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Salvar o estado do plano numa transação ----------
-- O app roda o motor e envia o estado completo; a função grava tudo de uma vez.
-- security invoker: respeita o RLS do usuário que chama.
create or replace function public.save_plan_state(p_plan jsonb, p_weeks jsonb, p_sessions jsonb, p_events jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_plan_id uuid := (p_plan ->> 'id')::uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  insert into plans (id, user_id, status, athlete_profile, race_name, race_date, mode, plan_start, revision, evaluated, injury, warnings, updated_at)
  values (v_plan_id, v_uid, coalesce(p_plan ->> 'status', 'active'), p_plan -> 'athlete_profile',
          p_plan -> 'athlete_profile' ->> 'raceName', (p_plan -> 'athlete_profile' ->> 'raceDate')::date,
          p_plan -> 'athlete_profile' ->> 'mode', (p_plan ->> 'plan_start')::date, (p_plan ->> 'revision')::int,
          coalesce(array(select jsonb_array_elements_text(p_plan -> 'evaluated'))::date[], '{}'),
          p_plan -> 'injury', coalesce(array(select jsonb_array_elements_text(p_plan -> 'warnings')), '{}'), now())
  on conflict (id) do update set
    status = excluded.status, athlete_profile = excluded.athlete_profile, race_name = excluded.race_name,
    race_date = excluded.race_date, mode = excluded.mode, revision = excluded.revision,
    evaluated = excluded.evaluated, injury = excluded.injury, warnings = excluded.warnings, updated_at = now()
  where plans.user_id = v_uid;

  -- o plano precisa ser do usuário (impede gravar semanas/eventos no plano de outra pessoa)
  if not exists (select 1 from plans where id = v_plan_id and user_id = v_uid) then
    raise exception 'plan not found' using errcode = '42501';
  end if;

  delete from plan_weeks w where w.plan_id = v_plan_id
    and w.idx not in (select (x ->> 'idx')::int from jsonb_array_elements(p_weeks) x);
  insert into plan_weeks (plan_id, user_id, idx, start_date, phase, target_km, planned_km, dplus, recovery, paused)
  select v_plan_id, v_uid, (x ->> 'idx')::int, (x ->> 'start_date')::date, (x ->> 'phase')::smallint,
         (x ->> 'target_km')::numeric, (x ->> 'planned_km')::numeric, coalesce((x ->> 'dplus')::int, 0),
         coalesce((x ->> 'recovery')::boolean, false), coalesce((x ->> 'paused')::boolean, false)
  from jsonb_array_elements(p_weeks) x
  on conflict (plan_id, idx) do update set start_date = excluded.start_date, phase = excluded.phase,
    target_km = excluded.target_km, planned_km = excluded.planned_km, dplus = excluded.dplus,
    recovery = excluded.recovery, paused = excluded.paused;

  delete from sessions s where s.plan_id = v_plan_id
    and s.id not in (select x ->> 'id' from jsonb_array_elements(p_sessions) x);
  insert into sessions (plan_id, id, user_id, date, type, hard, title, km, dplus, steps, status, real_km, rpe, moved, updated_at)
  select v_plan_id, x ->> 'id', v_uid, (x ->> 'date')::date, x ->> 'type', coalesce((x ->> 'hard')::boolean, false),
         x ->> 'title', (x ->> 'km')::numeric, coalesce((x ->> 'dplus')::int, 0), coalesce(x -> 'steps', '[]'),
         x ->> 'status', (x ->> 'real_km')::numeric, (x ->> 'rpe')::smallint, coalesce((x ->> 'moved')::boolean, false), now()
  from jsonb_array_elements(p_sessions) x
  on conflict (plan_id, id) do update set date = excluded.date, type = excluded.type, hard = excluded.hard,
    title = excluded.title, km = excluded.km, dplus = excluded.dplus, steps = excluded.steps, status = excluded.status,
    real_km = excluded.real_km, rpe = excluded.rpe, moved = excluded.moved, updated_at = now();

  delete from plan_events e where e.plan_id = v_plan_id;
  insert into plan_events (plan_id, user_id, date, kind, text, seq)
  select v_plan_id, v_uid, (x ->> 'date')::date, x ->> 'kind', x ->> 'text', (ord - 1)::int
  from jsonb_array_elements(p_events) with ordinality as t(x, ord);
end $$;

grant execute on function public.save_plan_state(jsonb, jsonb, jsonb, jsonb) to authenticated;
