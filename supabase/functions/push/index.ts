// Edge Function "push": o app ativa/desativa notificações e pede um teste.
// Ações (POST JSON { action, ... }, com o login do usuário):
//   public_key                         → { publicKey }      chave pública para o navegador inscrever o aparelho
//   subscribe { subscription, tz }     → { ok }             guarda o aparelho (e cria as preferências, se não houver)
//   unsubscribe { endpoint }           → { ok }
//   test                               → { sent }           manda uma notificação de teste para os aparelhos do usuário
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendToUser, vapidKeys } from '../_shared/webpush.ts';

const ALLOWED = (Deno.env.get('APP_ORIGIN') ?? '*').split(',').map(s => s.trim()).filter(Boolean);
let cors: Record<string, string> = {};
function setCors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  const allow = ALLOWED.includes('*') ? '*' : ALLOWED.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) ? origin : ALLOWED[0];
  cors = { 'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async req => {
  setCors(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await admin.auth.getUser(jwt);
  const user = auth?.user;
  if (!user) return json({ error: 'Faça login de novo.' }, 401);
  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { /* corpo vazio */ }

  try {
    switch (body.action) {
      case 'public_key':
        return json({ publicKey: (await vapidKeys(admin)).publicKey });

      case 'subscribe': {
        const sub = body.subscription;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return json({ error: 'Inscrição inválida' }, 400);
        if (!/^https:\/\//.test(sub.endpoint)) return json({ error: 'Endereço inválido' }, 400);
        const { error } = await admin.from('push_subscriptions').upsert({ endpoint: sub.endpoint, user_id: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
        if (error) throw error;
        const tz = typeof body.tz === 'string' && body.tz.length < 64 ? body.tz : 'America/Sao_Paulo';
        const { data: prefs } = await admin.from('notification_prefs').select('user_id').eq('user_id', user.id).maybeSingle();
        if (!prefs) await admin.from('notification_prefs').insert({ user_id: user.id, tz });
        else await admin.from('notification_prefs').update({ tz, updated_at: new Date().toISOString() }).eq('user_id', user.id);
        return json({ ok: true });
      }

      case 'unsubscribe':
        if (body.endpoint) await admin.from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', user.id);
        return json({ ok: true });

      case 'test': {
        const sent = await sendToUser(admin, user.id, { title: 'Runquivo', body: 'Notificações funcionando! Você vai receber o lembrete dos treinos aqui.', url: '/', tag: 'teste' });
        return json({ sent });
      }

      default:
        return json({ error: 'Ação desconhecida' }, 400);
    }
  } catch (e: any) {
    console.error(e);
    return json({ error: e?.message ?? 'Erro inesperado' }, 500);
  }
});
