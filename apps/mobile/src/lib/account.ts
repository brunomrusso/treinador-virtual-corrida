import { supabase } from './supabase';

/** Exclui a conta e todos os dados (Edge Function "account"). Depois, encerra a sessão neste aparelho. */
export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('account', { body: { action: 'delete' } });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context?.json())?.error ?? msg; } catch { /* sem corpo */ }
    throw new Error(msg);
  }
  await supabase.auth.signOut({ scope: 'local' });
}
