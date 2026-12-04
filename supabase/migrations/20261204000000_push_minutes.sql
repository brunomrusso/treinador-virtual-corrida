-- Notificações: horário com minutos (00, 15, 30 ou 45) e agendador a cada 15 minutos.
alter table public.notification_prefs add column if not exists minute smallint not null default 0 check (minute in (0, 15, 30, 45));

select cron.unschedule('runquivo-push') where exists (select 1 from cron.job where jobname = 'runquivo-push');
select cron.schedule('runquivo-push', '*/15 * * * *', $cron$
  select net.http_post(
    url := 'https://ychwvjypchihidqyshbg.supabase.co/functions/v1/push-cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id = 1)),
    body := '{}'::jsonb
  );
$cron$);
