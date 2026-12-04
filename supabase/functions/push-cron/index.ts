// Edge Function "push-cron": chamada a cada 15 minutos pelo agendador do banco (pg_cron), com o segredo da tabela push_config.
// Para cada usuário com notificações, no horário local dele:
//   - lembrete do treino do dia (se houver treino pendente hoje);
//   - domingo às 19h: resumo da semana que começa (treinos e km) — ou, se ainda há treino hoje, o aviso de que falta ele.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendToUser } from '../_shared/webpush.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const WEEKLY_HOUR = 19;

/** Data (YYYY-MM-DD), hora e dia da semana (0 = domingo) no fuso do usuário. */
function localNow(tz: string) {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date()); }
  catch { return localNow('America/Sao_Paulo'); }
  const g = (t: string) => parts.find(p => p.type === t)?.value ?? '';
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hour: Number(g('hour')), slot: Math.floor(Number(g('minute')) / 15) * 15, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')) };
}
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmtKm = (km: number) => String(Math.round(km * 10) / 10).replace('.', ',');

Deno.serve(async req => {
  const { data: cfg } = await admin.from('push_config').select('cron_secret').eq('id', 1).maybeSingle();
  if (!cfg?.cron_secret || req.headers.get('x-cron-secret') !== cfg.cron_secret) return new Response('forbidden', { status: 403 });

  const { data: prefs } = await admin.from('notification_prefs').select('*').or('daily.eq.true,weekly.eq.true');
  let sent = 0;
  for (const p of prefs ?? []) {
    try {
      const now = localNow(p.tz);
      const { data: plan } = await admin.from('plans').select('id').eq('user_id', p.user_id).eq('status', 'active').maybeSingle();
      if (!plan) continue;

      if (p.daily && now.hour === p.hour && now.slot === (p.minute ?? 0) && p.last_daily !== now.date) {
        const { data: s } = await admin.from('sessions').select('id, title, km, type, status')
          .eq('plan_id', plan.id).eq('date', now.date).eq('status', 'pending').limit(1).maybeSingle();
        if (s) {
          const body = s.type === 'race' ? `Dia de prova! ${s.title} · boa corrida 🏁` : `${s.title} · ${fmtKm(Number(s.km))} km. Bora?`;
          sent += await sendToUser(admin, p.user_id, { title: 'Treino de hoje', body, url: `/session/${encodeURIComponent(s.id)}`, tag: `daily-${now.date}` });
        }
        await admin.from('notification_prefs').update({ last_daily: now.date }).eq('user_id', p.user_id);
      }

      if (p.weekly && now.dow === 0 && now.hour === WEEKLY_HOUR && now.slot === 0 && p.last_weekly !== now.date) {
        // Ainda tem treino hoje (ex.: longão no fim do dia)? A semana nova só aparece depois dele.
        const { data: left } = await admin.from('sessions').select('title, km').eq('plan_id', plan.id).eq('date', now.date).eq('status', 'pending').limit(1).maybeSingle();
        if (left) {
          sent += await sendToUser(admin, p.user_id, { title: 'Falta um treino', body: `${left.title} de hoje (${fmtKm(Number(left.km))} km). Assim que você concluir, a próxima semana é liberada.`, url: '/', tag: `weekly-${now.date}` });
        } else {
          const from = addDays(now.date, 1), to = addDays(now.date, 7);
          const { data: week } = await admin.from('sessions').select('km, type').eq('plan_id', plan.id).gte('date', from).lte('date', to);
          if (week?.length) {
            const km = week.reduce((a, x) => a + Number(x.km), 0);
            const races = week.filter(x => x.type === 'race').length;
            const body = `${week.length} treino${week.length > 1 ? 's' : ''} · ${fmtKm(km)} km${races ? ' · tem prova nesta semana!' : ''}. Já está liberada no app.`;
            sent += await sendToUser(admin, p.user_id, { title: 'Sua semana', body, url: '/plan', tag: `weekly-${now.date}` });
          }
        }
        await admin.from('notification_prefs').update({ last_weekly: now.date }).eq('user_id', p.user_id);
      }
    } catch (e) {
      console.error('cron user', p.user_id, e);
    }
  }
  return new Response(JSON.stringify({ users: prefs?.length ?? 0, sent }), { headers: { 'Content-Type': 'application/json' } });
});
