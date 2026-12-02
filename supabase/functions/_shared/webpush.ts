// Envio de Web Push (VAPID). As chaves ficam na tabela push_config (geradas uma vez, só o servidor lê).
import webpush from 'npm:web-push@3.6.7';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SUBJECT = 'https://treinador-virtual-corrida.onrender.com';

/** Chaves VAPID: lê do banco; se ainda não existem, gera e guarda. */
export async function vapidKeys(admin: SupabaseClient): Promise<{ publicKey: string; privateKey: string }> {
  const read = async () => {
    const { data, error } = await admin.from('push_config').select('public_key, private_key').eq('id', 1).maybeSingle();
    if (error) throw new Error(`Notificações ainda não configuradas no banco: rode a migração 20261203100000_push.sql (${error.message}).`);
    return data;
  };
  let row = await read();
  if (!row) { await admin.from('push_config').insert({ id: 1 }); row = await read(); } // linha de configuração faltando
  if (row?.public_key && row?.private_key) return { publicKey: row.public_key, privateKey: row.private_key };
  const k = webpush.generateVAPIDKeys();
  // só grava se ninguém gravou antes (duas chamadas ao mesmo tempo não trocam a chave)
  await admin.from('push_config').update({ public_key: k.publicKey, private_key: k.privateKey }).eq('id', 1).is('public_key', null);
  row = await read();
  if (!row?.public_key || !row?.private_key) throw new Error('Não foi possível criar as chaves de notificação.');
  return { publicKey: row.public_key, privateKey: row.private_key };
}

export interface Payload { title: string; body: string; url?: string; tag?: string }

/**
 * Envia para todos os aparelhos do usuário. Aparelhos que não existem mais (404/410) são removidos.
 * Devolve quantos receberam.
 */
export async function sendToUser(admin: SupabaseClient, userId: string, payload: Payload): Promise<number> {
  const keys = await vapidKeys(admin);
  const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', userId);
  let ok = 0;
  for (const s of subs ?? []) {
    try {
      const req = webpush.generateRequestDetails(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { vapidDetails: { subject: SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 6 * 3600, urgency: 'normal' },
      );
      const res = await fetch(req.endpoint, { method: req.method, headers: req.headers as Record<string, string>, body: req.body as Uint8Array });
      if (res.status === 404 || res.status === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      else if (res.ok) ok++;
      else console.error('push', res.status, await res.text().catch(() => ''));
    } catch (e) {
      console.error('push error', e);
    }
  }
  return ok;
}
