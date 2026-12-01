// Edge Function "strava-webhook": recebe os avisos do Strava (webhooks) em tempo real.
// Esta função é chamada pelo Strava, não pelo app: publique com a verificação de JWT DESLIGADA.
//
// - GET: validação da inscrição (o Strava manda hub.challenge; devolvemos se o verify_token bater)
// - atleta revogou o acesso (object_type athlete, updates.authorized = "false"): apaga a conexão e as atividades
// - atividade criada/alterada: busca no Strava e guarda em strava_activities (só corridas, com o trajeto)
// - atividade apagada: remove de strava_activities
//
// Segredo necessário: STRAVA_VERIFY_TOKEN (o mesmo texto usado ao criar a inscrição).
// Também usa STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET para renovar o acesso do atleta quando expira.

import { createClient } from 'npm:@supabase/supabase-js@2';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const VERIFY = Deno.env.get('STRAVA_VERIFY_TOKEN');
const CLIENT_ID = Deno.env.get('STRAVA_CLIENT_ID');
const CLIENT_SECRET = Deno.env.get('STRAVA_CLIENT_SECRET');
const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];

interface Conn { user_id: string; athlete_id: number; access_token: string; refresh_token: string; expires_at: number }

async function freshToken(conn: Conn): Promise<string> {
  if (conn.expires_at - 3600 > Date.now() / 1000) return conn.access_token;
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: conn.refresh_token }),
  });
  const t = await res.json();
  if (!res.ok) throw new Error(t?.message ?? 'refresh falhou');
  await admin.from('strava_connections').update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at }).eq('user_id', conn.user_id);
  return t.access_token;
}

async function handle(ev: Record<string, any>) {
  const owner = Number(ev.owner_id);
  if (ev.object_type === 'athlete' && String(ev.updates?.authorized) === 'false') {
    const { data: conn } = await admin.from('strava_connections').select('user_id').eq('athlete_id', owner).maybeSingle();
    if (conn) await admin.from('strava_activities').delete().eq('user_id', conn.user_id);
    await admin.from('strava_connections').delete().eq('athlete_id', owner);
    return;
  }
  if (ev.object_type !== 'activity') return;
  const id = Number(ev.object_id);
  if (ev.aspect_type === 'delete') { await admin.from('strava_activities').delete().eq('id', id); return; }

  const { data: conn } = await admin.from('strava_connections').select('*').eq('athlete_id', owner).maybeSingle<Conn>();
  if (!conn) return; // atleta não usa o app (ou desconectou)
  const res = await fetch(`https://www.strava.com/api/v3/activities/${id}`, { headers: { Authorization: `Bearer ${await freshToken(conn)}` } });
  if (!res.ok) return;
  const a = await res.json();
  const type = a.sport_type ?? a.type;
  if (!RUN_TYPES.includes(type)) { await admin.from('strava_activities').delete().eq('id', id); return; } // mudou para pedal, etc.
  await admin.from('strava_activities').upsert({
    id: a.id, user_id: conn.user_id, athlete_id: owner, name: a.name ?? null, sport_type: type,
    date: String(a.start_date_local).slice(0, 10), km: Math.round((a.distance ?? 0) / 10) / 100,
    moving_min: Math.round((a.moving_time ?? 0) / 60), elev_gain: Math.round(a.total_elevation_gain ?? 0),
    avg_hr: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
    polyline: a.map?.summary_polyline || a.map?.polyline || null, updated_at: new Date().toISOString(),
    ...splitsOf(a),
  });
}

/** Parciais por km e voltas do relógio (mesmo formato da função "strava"). */
function splitsOf(a: Record<string, any>) {
  const hr = (x: any) => (x?.average_heartrate ? Math.round(x.average_heartrate) : null);
  const splits = Array.isArray(a.splits_metric) ? a.splits_metric.map((x: any) => ({
    km: Math.round((x.distance ?? 0) / 10) / 100, sec: Math.round(x.moving_time ?? x.elapsed_time ?? 0), elev: Math.round(x.elevation_difference ?? 0), hr: hr(x),
  })).filter((x: any) => x.km > 0.05 && x.sec > 0) : [];
  // Voltas: tempo total (elapsed), para não sumirem as pausas paradas; "mov" guarda o tempo em movimento
  const laps = Array.isArray(a.laps) ? a.laps.map((x: any) => ({
    km: Math.round((x.distance ?? 0) / 10) / 100, sec: Math.round(x.elapsed_time ?? x.moving_time ?? 0), mov: Math.round(x.moving_time ?? 0),
    elev: Math.round(x.total_elevation_gain ?? 0), hr: hr(x),
  })).filter((x: any) => x.sec > 0) : [];
  return { splits, laps };
}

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
  // O Strava exige resposta em até 2 segundos: respondemos já e processamos em seguida
  const work = handle(ev).catch(e => console.error('strava-webhook', e));
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work); else await work;
  return new Response('ok');
});
