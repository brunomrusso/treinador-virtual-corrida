-- Atividades do Strava guardadas no banco (chegam pelo webhook em tempo real ou pela sincronização).
-- O app lê daqui em vez de consultar o Strava a cada abertura. Inclui o trajeto (polyline) para o mapa.
-- Pelos termos do Strava, esses dados só são mostrados ao próprio atleta (RLS abaixo).

create table public.strava_activities (
  id bigint primary key,                 -- id da atividade no Strava
  user_id uuid not null references auth.users (id) on delete cascade,
  athlete_id bigint not null,
  name text,
  sport_type text not null,
  date date not null,                    -- data local da atividade
  km numeric(7,2) not null,
  moving_min int not null,
  elev_gain int not null default 0,
  avg_hr int,
  polyline text,                         -- trajeto resumido (formato polyline do Google)
  updated_at timestamptz not null default now()
);
create index strava_activities_user_date_idx on public.strava_activities (user_id, date);

alter table public.strava_activities enable row level security;
-- O atleta só lê as próprias atividades; quem grava é o servidor (Edge Functions com service role)
create policy "own activities (read)" on public.strava_activities for select using (user_id = auth.uid());
