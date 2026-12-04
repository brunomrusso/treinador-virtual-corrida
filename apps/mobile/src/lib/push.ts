import { Platform } from 'react-native';
import { supabase } from './supabase';
import { isIOS, isStandalone } from './pwa';

/**
 * Notificações pelo navegador (Web Push): funciona no app instalado (Android e iPhone com iOS 16.4+)
 * e no navegador do computador/Android. No iPhone, só com o app adicionado à Tela de Início.
 */
export interface NotifPrefs { daily: boolean; weekly: boolean; strava: boolean; hour: number; minute: number; tz: string }
export type PushSupport = 'ok' | 'ios-install' | 'unsupported';

const web = Platform.OS === 'web' && typeof window !== 'undefined';

export function pushSupport(): PushSupport {
  if (!web) return 'unsupported';
  if (isIOS() && !isStandalone()) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('push', { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as any).context?.json?.(); if (j?.error) msg = j.error; } catch { /* sem corpo */ }
    throw new Error(msg);
  }
  return data as T;
}

function keyToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, ch => ch.charCodeAt(0));
}

async function registration() {
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  return reg;
}

/** Este aparelho está inscrito e com permissão? */
export async function isSubscribed(): Promise<boolean> {
  if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(await reg?.pushManager.getSubscription());
}

/** Pede permissão, inscreve este aparelho e guarda no servidor. */
export async function enablePush(): Promise<void> {
  if (pushSupport() !== 'ok') throw new Error('Este navegador não recebe notificações.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Permissão negada. Libere as notificações do Runquivo nas configurações do navegador ou do celular.');
  const reg = await registration();
  const { publicKey } = await call<{ publicKey: string }>({ action: 'public_key' });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) as unknown as BufferSource });
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  await call({ action: 'subscribe', subscription: sub.toJSON(), tz });
}

/** Desinscreve este aparelho (os outros continuam recebendo). */
export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await call({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => { /* segue: o servidor limpa quando falhar o envio */ });
    await sub.unsubscribe();
  }
}

export const sendTestPush = () => call<{ sent: number }>({ action: 'test' });

export async function loadPrefs(): Promise<NotifPrefs | null> {
  const { data } = await supabase.from('notification_prefs').select('*').maybeSingle();
  return data ? { daily: data.daily, weekly: data.weekly, strava: data.strava ?? true, hour: data.hour, minute: data.minute ?? 0, tz: data.tz } : null;
}

export async function savePrefs(p: Partial<NotifPrefs>): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return;
  const { error } = await supabase.from('notification_prefs').upsert({ user_id: u.user.id, ...p, updated_at: new Date().toISOString() });
  if (error) throw error;
}
