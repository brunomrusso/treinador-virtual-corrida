import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { LEGAL } from '../legal';
import { supabase } from '../lib/supabase';
import { clearResultsCache } from '../lib/raceHistory';

/** ok = aceitou a versão atual dos termos e o uso de dados de saúde; missing = precisa aceitar; null = verificando */
type Consent = 'ok' | 'missing' | null;
interface AuthValue { session: Session | null; loading: boolean; consent: Consent; acceptConsent: () => Promise<void>; signOut: () => Promise<void> }
const AuthCtx = createContext<AuthValue>({ session: null, loading: true, consent: null, acceptConsent: async () => {}, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [consent, setConsent] = useState<Consent>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) { setConsent(null); return; }
    setConsent(null);
    supabase.from('profiles').select('terms_version, health_consent_at').eq('id', userId).maybeSingle().then(({ data, error }) => {
      // Se o banco ainda não tem as colunas (migration não aplicada), não trava o app
      if (error) { setConsent('ok'); return; }
      setConsent(data?.terms_version === LEGAL.version && data?.health_consent_at ? 'ok' : 'missing');
    });
  }, [userId]);

  const acceptConsent = useCallback(async () => {
    if (!userId) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from('profiles').update({ terms_version: LEGAL.version, terms_accepted_at: now, health_consent_at: now }).eq('id', userId);
    if (error) throw error;
    setConsent('ok');
  }, [userId]);

  return (
    <AuthCtx.Provider value={{ session, loading: loading || (!!userId && consent === null), consent, acceptConsent, signOut: async () => { clearResultsCache(); await supabase.auth.signOut(); } }}>
      {children}
    </AuthCtx.Provider>
  );
}
export const useAuth = () => useContext(AuthCtx);
