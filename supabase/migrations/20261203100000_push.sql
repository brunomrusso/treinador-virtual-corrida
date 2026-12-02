-- Notificações (Web Push): inscrições dos aparelhos, preferências e o agendador que dispara a cada hora.

-- Chaves de envio (VAPID) e segredo do agendador: só o servidor lê (RLS ligado, sem políticas).
-- As chaves são geradas pela função "push" na primeira vez que alguém ativa as notificações.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  public_key text,
  private_key text,
  cron_secret text not null default (md5(random()::text || clock_timestamp()::text) || md5(random()::text))
);
alter table public.push_config enable row level security;
insert into public.push_config (id) values (1) on conflict (id) do nothing;

-- Aparelhos inscritos (um usuário pode ter celular e computador). Só o servidor mexe.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

-- Preferências: o próprio usuário lê e grava as suas.
create table if not exists public.notification_prefs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  daily boolean not null default true,      -- lembrete no dia de treino
  weekly boolean not null default true,     -- resumo da semana, domingo à noite
  hour smallint not null default 7 check (hour between 0 and 23),
  tz text not null default 'America/Sao_Paulo',
  last_daily date,
  last_weekly date,
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
drop policy if exists "own prefs" on public.notification_prefs;
create policy "own prefs" on public.notification_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Agendador: a cada hora chama a função "push-cron" (que decide quem recebe naquele horário local).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.unschedule('runquivo-push') where exists (select 1 from cron.job where jobname = 'runquivo-push');
select cron.schedule('runquivo-push', '0 * * * *', $cron$
  select net.http_post(
    url := 'https://ychwvjypchihidqyshbg.supabase.co/functions/v1/push-cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id = 1)),
    body := '{}'::jsonb
  );
$cron$);
