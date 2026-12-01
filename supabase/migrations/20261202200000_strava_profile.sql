-- Perfil de altimetria da corrida (até ~200 pontos [km, altitude em m]), buscado no Strava na 1ª vez que o treino é aberto.
alter table public.strava_activities add column if not exists profile jsonb;
