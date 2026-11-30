import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  autoAdapt, createPlan, endInjury, moveSession, registerInjury, setSessionStatus, setSessionTerrain, toISO, updateProfile,
  type AthleteProfile, type PlanState, type Severity, type Terrain,
} from '@tvc/engine';
import { archiveActivePlan, loadActivePlan, recordInjury, savePlan } from '../lib/planRepo';
import { useAuth } from './AuthContext';
import { notify } from '../lib/notify';

interface PlanValue {
  loading: boolean;
  plan: PlanState | null;
  today: string;
  create: (p: AthleteProfile) => Promise<void>;
  setStatus: (id: string, status: 'pending' | 'done' | 'skipped', extra?: { realKm?: number | null; rpe?: number | null }) => Promise<void>;
  move: (id: string, toDate: string) => Promise<string | null>;
  setTerrain: (id: string, terrain: Terrain) => Promise<void>;
  injury: (input: { severity: Severity; days: number; area?: string }) => Promise<void>;
  recovered: () => Promise<void>;
  changeProfile: (p: AthleteProfile) => Promise<void>;
  reset: () => Promise<void>;
  reload: () => Promise<void>;
}
const PlanCtx = createContext<PlanValue | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [loading, setLoading] = useState(true);
  const planId = useRef<string | null>(null);
  const today = toISO(new Date());

  /** Aplica uma mudança: mostra na hora e grava no servidor; desfaz se falhar. */
  const commit = useCallback(async (next: PlanState, prev: PlanState | null) => {
    setPlan(next);
    try { await savePlan(planId.current!, next); }
    catch (e: any) { setPlan(prev); notify('Não foi possível salvar', e?.message ?? 'Verifique sua conexão e tente de novo.'); throw e; }
  }, []);

  const reload = useCallback(async () => {
    if (!userId) { setPlan(null); planId.current = null; setLoading(false); return; }
    setLoading(true);
    try {
      const stored = await loadActivePlan();
      if (!stored) { setPlan(null); planId.current = null; return; }
      planId.current = stored.id;
      const { state, adapted } = autoAdapt(stored.state, today);
      if (state !== stored.state) await commit(state, stored.state).catch(() => {});
      else setPlan(state);
      if (adapted) notify('Plano readaptado', state.log[0]?.text ?? '');
    } catch (e: any) {
      notify('Erro ao carregar o plano', e?.message ?? '');
    } finally { setLoading(false); }
  }, [userId, today, commit]);

  useEffect(() => { reload(); }, [reload]);

  const value: PlanValue = {
    loading, plan, today, reload,
    create: async p => {
      await archiveActivePlan();
      planId.current = Crypto.randomUUID();
      await commit(createPlan(p, today), null);
    },
    setStatus: async (id, status, extra) => { if (plan) await commit(setSessionStatus(plan, id, status, extra), plan); },
    move: async (id, toDate) => {
      if (!plan) return null;
      const r = moveSession(plan, id, toDate);
      if (r.error) { notify('Não dá para mover', r.error); return null; }
      await commit(r.state, plan);
      return r.warning;
    },
    setTerrain: async (id, terrain) => { if (plan) await commit(setSessionTerrain(plan, id, terrain), plan); },
    injury: async input => {
      if (!plan) return;
      const next = registerInjury(plan, today, input);
      await commit(next, plan);
      if (next.injury) recordInjury(planId.current!, next.injury).catch(() => {});
    },
    recovered: async () => { if (plan) await commit(endInjury(plan, today), plan); },
    changeProfile: async p => { if (plan) await commit(updateProfile(plan, today, p), plan); },
    reset: async () => { await archiveActivePlan(); planId.current = null; setPlan(null); },
  };
  return <PlanCtx.Provider value={value}>{children}</PlanCtx.Provider>;
}

export function usePlan() {
  const v = useContext(PlanCtx);
  if (!v) throw new Error('usePlan fora do PlanProvider');
  return v;
}
