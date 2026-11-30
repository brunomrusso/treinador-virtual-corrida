// Edge Function "strava-webhook": recebe os avisos do Strava (webhooks).
// Esta função é chamada pelo Strava, não pelo app: publique com a verificação de JWT DESLIGADA.
//
// - GET: validação da inscrição (o Strava manda hub.challenge; devolvemos se o verify_token bater)
// - POST, atleta revogou o acesso (object_type athlete, updates.authorized = "false"): apagamos os tokens dele
// - POST, atividade nova: por enquanto ignorada (o app importa ao abrir); fica para a sincronização em tempo real
//
// Segredo necessário: STRAVA_VERIFY_TOKEN (qualquer texto longo, o mesmo usado ao criar a inscrição).

import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const VERIFY = Deno.env.get('STRAVA_VERIFY_TOKEN');

Deno.serve(async req => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const ok = VERIFY && url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === VERIFY;
    if (!ok) return new Response('forbidden', { status: 403 });
    return new Response(JSON.stringify({ 'hub.challenge': url.searchParams.get('hub.challenge') }), { headers: { 'Content-Type': 'application/json' } });
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  let ev: Record<string, any> = {};
  try { ev = await req.json(); } catch { return new Response('ok'); }
  if (ev.object_type === 'athlete' && String(ev.updates?.authorized) === 'false' && ev.owner_id) {
    await admin.from('strava_connections').delete().eq('athlete_id', ev.owner_id);
  }
  // O Strava exige resposta 200 em até 2 segundos
  return new Response('ok');
});
