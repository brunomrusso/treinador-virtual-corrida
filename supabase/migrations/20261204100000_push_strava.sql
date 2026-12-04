-- Notificações: aviso quando uma corrida nova chega do Strava (ligado por padrão).
alter table public.notification_prefs add column if not exists strava boolean not null default true;
