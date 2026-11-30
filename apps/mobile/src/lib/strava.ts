import type { Activity } from '@tvc/engine';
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
