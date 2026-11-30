-- Feedback do treino e integração com o Strava

alter table public.sessions
  add column real_min numeric(6,1),
  add column real_dplus int,
  add column feeling text check (feeling in ('easy', 'ok', 'hard')),
  add column note text check (char_length(note) <= 500),
  add column source text check (source in ('manual', 'strava')),
  add column activity_ids bigint[];

-- Conexão de cada usuário com o Strava. Os tokens são secretos: RLS ligado e NENHUMA política,
-- então o app não lê esta tabela; só a Edge Function "strava" (com a service role) acessa.
create table public.strava_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  athlete_id bigint not null,
  athlete_name text,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  scope text,
  last_sync_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.strava_connections enable row level security;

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
  insert into sessions (plan_id, id, user_id, date, type, hard, title, km, dplus, steps, status, real_km, rpe, moved, terrain, variants,
                        real_min, real_dplus, feeling, note, source, activity_ids, updated_at)
  select v_plan_id, x ->> 'id', v_uid, (x ->> 'date')::date, x ->> 'type', coalesce((x ->> 'hard')::boolean, false),
         x ->> 'title', (x ->> 'km')::numeric, coalesce((x ->> 'dplus')::int, 0), coalesce(x -> 'steps', '[]'),
         x ->> 'status', (x ->> 'real_km')::numeric, (x ->> 'rpe')::smallint, coalesce((x ->> 'moved')::boolean, false),
         x ->> 'terrain', nullif(x -> 'variants', 'null'::jsonb),
         (x ->> 'real_min')::numeric, (x ->> 'real_dplus')::int, x ->> 'feeling', x ->> 'note', x ->> 'source',
         case when jsonb_typeof(x -> 'activity_ids') = 'array' then array(select jsonb_array_elements_text(x -> 'activity_ids'))::bigint[] end,
         now()
  from jsonb_array_elements(p_sessions) x
  on conflict (plan_id, id) do update set date = excluded.date, type = excluded.type, hard = excluded.hard,
    title = excluded.title, km = excluded.km, dplus = excluded.dplus, steps = excluded.steps, status = excluded.status,
    real_km = excluded.real_km, rpe = excluded.rpe, moved = excluded.moved,
    terrain = excluded.terrain, variants = excluded.variants, real_min = excluded.real_min, real_dplus = excluded.real_dplus,
    feeling = excluded.feeling, note = excluded.note, source = excluded.source, activity_ids = excluded.activity_ids, updated_at = now();

  delete from plan_events e where e.plan_id = v_plan_id;
  insert into plan_events (plan_id, user_id, date, kind, text, seq)
  select v_plan_id, v_uid, (x ->> 'date')::date, x ->> 'kind', x ->> 'text', (ord - 1)::int
  from jsonb_array_elements(p_events) with ordinality as t(x, ord);
end $$;

