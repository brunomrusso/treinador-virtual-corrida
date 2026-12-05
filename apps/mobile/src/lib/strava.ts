import { useEffect, useState } from 'react';
import type { Activity, ProfilePoint, Split } from '@tvc/engine';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export interface StravaStatus { connected: boolean; athleteName: string | null; lastSyncAt: string | null }

/** Chama a Edge Function "strava" com o login do usuário e devolve a resposta (ou a mensagem de erro dela). */
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('strava', { body });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context?.json())?.error ?? msg; } catch { /* sem corpo */ }
    throw new Error(msg);
  }
  return data as T;
}

export const stravaStatus = () => call<StravaStatus>({ action: 'status' });
export const stravaSync = (after?: string) => call<{ activities: Activity[] }>({ action: 'sync', after }).then(r => r.activities);
export const stravaConnect = (code: string, scope?: string) => call<{ athleteName: string | null }>({ action: 'connect', code, scope });
/** Parciais por km, voltas e altimetria de uma corrida (a função busca no Strava só na 1ª vez e guarda no banco). */
export interface ActivityDetail { splits: Split[]; laps: Split[]; profile: ProfilePoint[] }
const detailCache = new Map<number, Promise<ActivityDetail>>();
export function stravaDetail(id: number) {
  if (!detailCache.has(id)) {
    const p = call<Partial<ActivityDetail>>({ action: 'detail', id }).then(r => ({ splits: r.splits ?? [], laps: r.laps ?? [], profile: r.profile ?? [] }));
    p.catch(() => detailCache.delete(id)); // erro não fica em cache: tenta de novo na próxima vez
    detailCache.set(id, p);
  }
  return detailCache.get(id)!;
}
/** Detalhe de um treino com uma ou mais atividades: parciais e voltas somadas; perfil emendado (km e tempo continuam). */
const combinedCache = new Map<string, Promise<ActivityDetail>>();
export function loadActivityDetail(ids: number[]): Promise<ActivityDetail> {
  const key = ids.join(',');
  if (!combinedCache.has(key)) {
    const p = Promise.all(ids.map(stravaDetail)).then(rs => {
      let off = 0, toff = 0;
      const profile = rs.flatMap(r => {
        const pts = r.profile.map(x => [x[0] + off, x[1] ?? null, x[2] ?? null, (x[3] ?? 0) + toff, x[4] ?? null, x[5] ?? null] as ProfilePoint);
        off += r.profile.at(-1)?.[0] ?? 0; toff += r.profile.at(-1)?.[3] ?? 0;
        return pts;
      });
      return { splits: rs.flatMap(r => r.splits), laps: rs.flatMap(r => r.laps), profile };
    });
    p.catch(() => combinedCache.delete(key));
    combinedCache.set(key, p);
  }
  return combinedCache.get(key)!;
}

/** Hook: detalhe do treino (carregando → dados ou erro). Mapa e gráficos usam a mesma busca. */
export function useActivityDetail(ids: number[] | null | undefined) {
  const key = ids?.join(',') ?? '';
  const [state, setState] = useState<{ data: ActivityDetail | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    setState({ data: null, error: null });
    loadActivityDetail(key.split(',').map(Number))
      .then(d => alive && setState({ data: d, error: null }))
      .catch((e: any) => alive && setState({ data: null, error: e?.message || 'erro desconhecido' }));
    return () => { alive = false; };
  }, [key]);
  return state;
}

export const stravaDisconnect = () => call<{ ok: boolean }>({ action: 'disconnect' });

const STATE_KEY = 'tvc_strava_state';

/** Leva o atleta para a tela de autorização do Strava. Volta em /strava-callback. */
export async function startStravaConnect() {
  if (Platform.OS !== 'web') throw new Error('Por enquanto, conecte o Strava pelo site do app no navegador.');
  const state = Math.random().toString(36).slice(2);
  try { sessionStorage.setItem(STATE_KEY, state); } catch { /* sem storage */ }
  const { url } = await call<{ url: string }>({ action: 'authorize_url', redirectUri: `${window.location.origin}/strava-callback`, state });
  window.location.assign(url);
}

export function checkStravaState(state?: string | null) {
  try { const saved = sessionStorage.getItem(STATE_KEY); sessionStorage.removeItem(STATE_KEY); return !saved || saved === state; } catch { return true; }
}

export const stravaActivityUrl = (id: number) => `https://www.strava.com/activities/${id}`;

/** Corridas do Strava já guardadas no banco (chegam pelo webhook ou pela sincronização). Não consulta o Strava. */
export async function loadStoredActivities(since: string): Promise<Activity[]> {
  const { data, error } = await supabase.from('strava_activities')
    .select('id, name, sport_type, date, km, moving_min, elev_gain, avg_hr, polyline').gte('date', since).order('date');
  if (error) throw error;
  return (data ?? []).map(r => ({
    id: Number(r.id), name: r.name ?? undefined, sportType: r.sport_type, date: r.date, km: Number(r.km),
    movingMin: r.moving_min, elevGain: r.elev_gain ?? 0, avgHr: r.avg_hr ?? null, hasGps: !!r.polyline,
  }));
}

/** Trajetos (polyline) das atividades, para desenhar o mapa. */
export async function loadRoutes(ids: number[]): Promise<string[]> {
  if (!ids.length) return [];
  const { data } = await supabase.from('strava_activities').select('id, polyline').in('id', ids);
  return (data ?? []).map(r => r.polyline).filter((p): p is string => !!p);
}

/** A última consulta direta ao Strava foi há mais de `hours` horas? (o webhook pode ter perdido algo) */
export const isStale = (lastSyncAt: string | null, hours = 6) => !lastSyncAt || Date.now() - new Date(lastSyncAt).getTime() > hours * 3600_000;

/** Corrida do Strava num dia (para ligar a uma prova do histórico) */
export interface StravaRun { id: number; name: string; sportType: string; km: number; movingSec: number; elapsedSec: number; elevGain: number; avgHr: number | null; isRace: boolean; hasGps: boolean }
export const stravaFindRuns = (date: string) => call<{ runs: StravaRun[] }>({ action: 'find', date }).then(r => r.runs);
