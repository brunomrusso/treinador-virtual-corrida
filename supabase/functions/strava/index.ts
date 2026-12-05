// Edge Function "strava": conecta a conta do Strava do atleta e busca as corridas feitas.
// O segredo do app Strava e os tokens dos atletas ficam só aqui (nunca no app).
//
// Ações (POST JSON { action, ... }, sempre com o login do usuário no header Authorization):
//   authorize_url { redirectUri, state }  → { url }   link para o atleta autorizar no Strava
//   connect { code }                      → { athleteName }
//   status                                → { connected, athleteName, lastSyncAt }
//   sync { after? (YYYY-MM-DD) }          → { activities: [...] }   corridas desde `after`
//   detail { id }                         → { splits, laps }   parciais por km e voltas (busca no Strava 1 vez e guarda)
//   find { date (YYYY-MM-DD) }            → { runs: [...] }   corridas daquele dia (para o histórico de provas; guarda no banco)
//   disconnect                            → { ok }
//
// Segredos necessários (Supabase → Edge Functions → Secrets): STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm prontos no ambiente das Edge Functions.

import { createClient } from 'npm:@supabase/supabase-js@2';

// CORS: só o site do app pode chamar. Segredo APP_ORIGIN = "https://seu-app.onrender.com" (vários separados por vírgula).
// Sem APP_ORIGIN, aceita qualquer origem (útil em desenvolvimento).
const ALLOWED = (Deno.env.get('APP_ORIGIN') ?? '*').split(',').map(s => s.trim()).filter(Boolean);
let cors: Record<string, string> = {};
function setCors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  const allow = ALLOWED.includes('*') ? '*' : ALLOWED.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) ? origin : ALLOWED[0];
  cors = { 'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CLIENT_ID = Deno.env.get('STRAVA_CLIENT_ID');
const CLIENT_SECRET = Deno.env.get('STRAVA_CLIENT_SECRET');
const SCOPE = 'read,activity:read_all';

const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];

/** Linha da tabela strava_activities a partir de uma atividade do Strava (só corridas são guardadas). */
function activityRow(a: Record<string, any>, userId: string, athleteId: number) {
  return {
    id: a.id, user_id: userId, athlete_id: athleteId, name: a.name ?? null, sport_type: a.sport_type ?? a.type,
    date: String(a.start_date_local).slice(0, 10), km: Math.round((a.distance ?? 0) / 10) / 100,
    moving_min: Math.round((a.moving_time ?? 0) / 60), elev_gain: Math.round(a.total_elevation_gain ?? 0),
    avg_hr: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
    polyline: a.map?.summary_polyline || a.map?.polyline || null, updated_at: new Date().toISOString(),
  };
}

/** Parciais por km e voltas do relógio, num formato compacto (só o que o gráfico usa). */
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

/**
 * Perfil da corrida: até ~500 pontos [km, altitude, FC, segundos, lat, lng], amostrados ao longo do percurso.
 * Altitude, FC ou posição podem ser null (esteira, corrida sem medir FC). Sem distância → [].
 */
type Pt = [number, number | null, number | null, number, number | null, number | null];
function profileOf(st: Record<string, any>): Pt[] {
  const dist: number[] = st?.distance?.data ?? [];
  const alt: number[] | undefined = st?.altitude?.data, hr: number[] | undefined = st?.heartrate?.data;
  const time: number[] = st?.time?.data ?? [], ll: [number, number][] | undefined = st?.latlng?.data;
  const n = dist.length;
  if (n < 2) return [];
  const step = Math.max(1, Math.ceil(n / 500));
  const r5 = (v: number) => Math.round(v * 1e5) / 1e5;
  const pt = (i: number): Pt => [Math.round(dist[i] / 10) / 100, alt ? Math.round(alt[i]) : null, hr && hr[i] ? Math.round(hr[i]) : null,
    Math.round(time[i] ?? 0), ll?.[i] ? r5(ll[i][0]) : null, ll?.[i] ? r5(ll[i][1]) : null];
  const out: Pt[] = [];
  for (let i = 0; i < n; i += step) out.push(pt(i));
  if ((n - 1) % step) out.push(pt(n - 1));
  return out;
}

interface Conn { user_id: string; athlete_id: number; athlete_name: string | null; access_token: string; refresh_token: string; expires_at: number; last_sync_at: string | null }

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? 'Falha ao falar com o Strava');
  return data;
}

/** Token válido: renova se faltar menos de 1 hora para expirar. */
async function freshToken(conn: Conn): Promise<string> {
  if (conn.expires_at - 3600 > Date.now() / 1000) return conn.access_token;
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  await admin.from('strava_connections').update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at }).eq('user_id', conn.user_id);
  return t.access_token;
}

Deno.serve(async req => {
  setCors(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!CLIENT_ID || !CLIENT_SECRET) return json({ error: 'Configure STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET nos segredos da função.' }, 500);

  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await admin.auth.getUser(jwt);
  const user = auth?.user;
  if (!user) return json({ error: 'Faça login de novo.' }, 401);

  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { /* corpo vazio */ }

  try {
    switch (body.action) {
      case 'authorize_url': {
        const redirect = String(body.redirectUri ?? '');
        if (!/^https?:\/\//.test(redirect)) return json({ error: 'redirectUri inválido' }, 400);
        const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: redirect, response_type: 'code', approval_prompt: 'auto', scope: SCOPE, state: String(body.state ?? '') });
        return json({ url: `https://www.strava.com/oauth/authorize?${q}` });
      }

      case 'connect': {
        if (!body.code) return json({ error: 'Código de autorização ausente' }, 400);
        const t = await tokenRequest({ grant_type: 'authorization_code', code: String(body.code) });
        const scope = String(body.scope ?? '');
        if (scope && !scope.includes('activity:read')) return json({ error: 'Para importar suas corridas, autorize o acesso às atividades.' }, 400);
        const athleteName = [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(' ') || null;
        const { error } = await admin.from('strava_connections').upsert({
          user_id: user.id, athlete_id: t.athlete?.id, athlete_name: athleteName,
          access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, scope,
        });
        if (error) throw error;
        return json({ athleteName });
      }

      case 'status': {
        const { data } = await admin.from('strava_connections').select('athlete_name, last_sync_at').eq('user_id', user.id).maybeSingle();
        return json({ connected: !!data, athleteName: data?.athlete_name ?? null, lastSyncAt: data?.last_sync_at ?? null });
      }

      case 'sync': {
        const { data: conn } = await admin.from('strava_connections').select('*').eq('user_id', user.id).maybeSingle<Conn>();
        if (!conn) return json({ error: 'Strava não conectado' }, 400);
        const token = await freshToken(conn);
        const after = body.after ? Math.floor(new Date(`${body.after}T00:00:00Z`).getTime() / 1000) - 86400 : Math.floor(Date.now() / 1000) - 45 * 86400;
        const activities: unknown[] = [];
        const rows: Record<string, unknown>[] = [];
        for (let page = 1; page <= 3; page++) {
          const res = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`, { headers: { Authorization: `Bearer ${token}` } });
          if (res.status === 401) return json({ error: 'O acesso ao Strava expirou. Conecte de novo.' }, 401);
          if (res.status === 429) return json({ error: 'O Strava pediu uma pausa. Tente daqui a alguns minutos.' }, 429);
          const list = await res.json();
          if (!Array.isArray(list)) throw new Error('Resposta inesperada do Strava');
          for (const a of list) {
            activities.push({
              id: a.id, name: a.name, sportType: a.sport_type ?? a.type,
              date: String(a.start_date_local).slice(0, 10),
              km: Math.round((a.distance ?? 0) / 100) / 10,
              movingMin: Math.round((a.moving_time ?? 0) / 60),
              elevGain: Math.round(a.total_elevation_gain ?? 0),
              avgHr: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
              hasGps: !!(a.map?.summary_polyline), trainer: !!a.trainer,
            });
            rows.push(activityRow(a, user.id, conn.athlete_id)); // todos os esportes: o app só usa corridas no plano
          }
          if (list.length < 100) break;
        }
        // Guarda as atividades no banco (com o trajeto): o app passa a ler de lá
        if (rows.length) await admin.from('strava_activities').upsert(rows);
        await admin.from('strava_connections').update({ last_sync_at: new Date().toISOString() }).eq('user_id', user.id);
        return json({ activities });
      }

      case 'detail': {
        const id = Number(body.id);
        if (!id) return json({ error: 'id ausente' }, 400);
        const { data: row } = await admin.from('strava_activities').select('splits, laps, profile').eq('id', id).eq('user_id', user.id).maybeSingle();
        if (!row) return json({ error: 'Atividade não encontrada' }, 404);
        const out = { splits: row.splits ?? [], laps: row.laps ?? [], profile: row.profile ?? [] };
        // Voltas gravadas antes de guardarmos as pausas (sem "mov"): busca de novo uma vez
        const oldLaps = Array.isArray(row.laps) && row.laps.length > 0 && row.laps[0]?.mov === undefined;
        // Perfis gravados antes da FC e das coordenadas (menos de 6 campos): busca de novo uma vez
        const oldProfile = Array.isArray(row.profile) && row.profile.length > 0 && (row.profile[0]?.length ?? 0) < 6;
        if (row.splits && row.profile && !oldLaps && !oldProfile) return json(out);
        const { data: conn } = await admin.from('strava_connections').select('*').eq('user_id', user.id).maybeSingle<Conn>();
        if (!conn) return json(out);
        const headers = { Authorization: `Bearer ${await freshToken(conn)}` };
        const patch: Record<string, unknown> = {};
        if (!row.splits || oldLaps) {
          const res = await fetch(`https://www.strava.com/api/v3/activities/${id}`, { headers });
          if (res.status === 429) return json({ error: 'O Strava pediu uma pausa. Tente daqui a alguns minutos.' }, 429);
          if (res.ok) Object.assign(patch, splitsOf(await res.json()));
        }
        if (!row.profile || oldProfile) {
          const res = await fetch(`https://www.strava.com/api/v3/activities/${id}/streams?keys=altitude,distance,heartrate,time,latlng&key_by_type=true`, { headers });
          if (res.ok) patch.profile = profileOf(await res.json());
          else if (res.status === 404) patch.profile = []; // sem GPS/altitude (esteira): não busca de novo
        }
        if (Object.keys(patch).length) await admin.from('strava_activities').update(patch).eq('id', id).eq('user_id', user.id);
        return json({ ...out, ...patch });
      }

      case 'find': {
        const date = String(body.date ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'data inválida' }, 400);
        const { data: conn } = await admin.from('strava_connections').select('*').eq('user_id', user.id).maybeSingle<Conn>();
        if (!conn) return json({ error: 'Strava não conectado' }, 400);
        const token = await freshToken(conn);
        // Janela larga (fuso): um dia antes até dois depois; filtra pela data local da atividade
        const t0 = Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 1000);
        const res = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${t0 - 86400}&before=${t0 + 2 * 86400}&per_page=50`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 401) return json({ error: 'O acesso ao Strava expirou. Conecte de novo.' }, 401);
        if (res.status === 429) return json({ error: 'O Strava pediu uma pausa. Tente daqui a alguns minutos.' }, 429);
        const list = await res.json();
        if (!Array.isArray(list)) throw new Error('Resposta inesperada do Strava');
        const day = list.filter((a: any) => String(a.start_date_local).slice(0, 10) === date && RUN_TYPES.includes(a.sport_type ?? a.type));
        if (day.length) await admin.from('strava_activities').upsert(day.map((a: any) => activityRow(a, user.id, conn.athlete_id)));
        return json({ runs: day.map((a: any) => ({
          id: a.id, name: a.name, sportType: a.sport_type ?? a.type, km: Math.round((a.distance ?? 0) / 10) / 100,
          movingSec: a.moving_time ?? 0, elapsedSec: a.elapsed_time ?? 0, elevGain: Math.round(a.total_elevation_gain ?? 0),
          avgHr: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
          isRace: a.workout_type === 1, hasGps: !!a.map?.summary_polyline,
        })) });
      }

      case 'disconnect': {
        const { data: conn } = await admin.from('strava_connections').select('*').eq('user_id', user.id).maybeSingle<Conn>();
        if (conn) {
          try { await fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { Authorization: `Bearer ${await freshToken(conn)}` } }); } catch { /* segue mesmo assim */ }
          await admin.from('strava_connections').delete().eq('user_id', user.id);
        }
        await admin.from('strava_activities').delete().eq('user_id', user.id); // dado do Strava sai junto
        await admin.from('race_results').update({ strava_id: null }).eq('user_id', user.id); // provas do histórico ficam, sem o vínculo
        return json({ ok: true });
      }

      default:
        return json({ error: 'Ação desconhecida' }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message ?? 'Erro inesperado' }, 500);
  }
});
