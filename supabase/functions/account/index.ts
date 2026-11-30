// Edge Function "account": exclusão da conta e de todos os dados (LGPD, art. 18).
// POST { action: 'delete' } com o login do usuário no header Authorization.
// Apaga o usuário no Auth; as tabelas têm "on delete cascade", então plano, treinos, lesões e conexão
// com o Strava somem junto. Antes, revoga o acesso no Strava.

import { createClient } from 'npm:@supabase/supabase-js@2';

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

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* vazio */ }
  if (body.action !== 'delete') return json({ error: 'Ação desconhecida' }, 400);

  try {
    // Revoga o acesso no Strava (melhor esforço: a conta é apagada mesmo se o Strava falhar)
    const { data: conn } = await admin.from('strava_connections').select('access_token').eq('user_id', user.id).maybeSingle();
    if (conn?.access_token) {
      try { await fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { Authorization: `Bearer ${conn.access_token}` } }); } catch { /* segue */ }
    }
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message ?? 'Erro ao excluir a conta' }, 500);
  }
});
