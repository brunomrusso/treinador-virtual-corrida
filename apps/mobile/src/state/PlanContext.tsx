import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  autoAdapt, applyDetraining, restoreLostMoved, applyFitnessEstimate, backfillTerrain, isRun, type Activity, canCloseWeekEarly, closeWeeks, dropTargetRace, extendRolling, createPlan, endInjury, matchActivities, setRealTerrain as setRealTerrainFn, moveSession, recordTest, removeRace as removeRaceFn, saveRace as saveRaceFn, registerInjury, setSessionStatus, setSessionTerrain, toISO, updateProfile,
  type AthleteProfile, type DoneDetails, type PlanState, type Severity, type Terrain, type Race, type TestInput, type TestKind,
} from '@tvc/engine';
import { archiveActivePlan, loadActivePlan, PlanConflictError, recordInjury, savePlan } from '../lib/planRepo';
import { isStale, loadStoredActivities, stravaConnect, stravaDisconnect, stravaStatus, stravaSync, type StravaStatus } from '../lib/strava';
import { useAuth } from './AuthContext';
import { notify } from '../lib/notify';

interface PlanValue {
  loading: boolean;
  plan: PlanState | null;
  today: string;
  create: (p: AthleteProfile) => Promise<void>;
  setStatus: (id: string, status: 'pending' | 'done' | 'skipped', extra?: DoneDetails) => Promise<void>;
  strava: StravaStatus | null;
  /** Outros esportes vindos do Strava (não entram no plano) */
  others: Activity[];
  /** Corridas do Strava carregadas (estimativa de nível) */
  runs: Activity[];
  /** Usa o nível estimado pelas corridas do Strava */
  applyStravaFitness: (vdot: number) => Promise<void>;
  syncStrava: (opts?: { silent?: boolean; lastSyncAt?: string | null }) => Promise<number>;
  finishStravaConnect: (code: string, scope?: string) => Promise<void>;
  disconnectStrava: () => Promise<void>;
  move: (id: string, toDate: string) => Promise<string | null>;
  setTerrain: (id: string, terrain: Terrain) => Promise<void>;
  /** Onde um treino já feito foi realizado de verdade (não mexe no plano) */
  setRealTerrain: (id: string, terrain: Terrain) => Promise<void>;
  injury: (input: { severity: Severity; days: number; area?: string }) => Promise<void>;
  recovered: () => Promise<void>;
  changeProfile: (p: AthleteProfile, message?: string) => Promise<void>;
  saveRace: (race: Race) => Promise<void>;
  removeRace: (id: string) => Promise<void>;
  submitTest: (sessionId: string, kind: TestKind, input: TestInput, apply: boolean) => Promise<void>;
  reset: () => Promise<void>;
  /** Cancela a prova-alvo e segue treinando em manutenção (histórico mantido) */
  dropTarget: () => Promise<void>;
  reload: () => Promise<void>;
}
const PlanCtx = createContext<PlanValue | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user.id ?? null;
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [loading, setLoading] = useState(true);
  // Para qual usuário o plano já foi carregado: evita mostrar "sem plano" no instante entre o login e a carga
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);
  const [strava, setStrava] = useState<StravaStatus | null>(null);
  // Outros esportes do Strava (musculação, pedal...): só para mostrar na semana
  const [others, setOthers] = useState<Activity[]>([]);
  // Corridas do Strava (para estimar o nível pela FC × ritmo)
  const [runs, setRuns] = useState<Activity[]>([]);
  const planRef = useRef<PlanState | null>(null);
  planRef.current = plan;
  const planId = useRef<string | null>(null);
  const today = toISO(new Date());

  // Versão do plano no banco que este aparelho conhece, e fila para gravar uma mudança de cada vez
  const baseRef = useRef<string | null>(null);
  // Último estado confirmado no banco: a próxima gravação manda só a diferença em relação a ele
  const savedRef = useRef<PlanState | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const reloadRef = useRef<() => Promise<void>>(async () => {});

  /** Aplica uma mudança: mostra na hora e grava no servidor; desfaz se falhar; recarrega se outro aparelho mudou o plano. */
  const commit = useCallback(async (next: PlanState, prev: PlanState | null) => {
    setPlan(next);
    const job = queue.current.catch(() => {}).then(async () => {
      try {
        baseRef.current = await savePlan(planId.current!, next, baseRef.current, savedRef.current);
        savedRef.current = next;
      }
      catch (e: any) {
        if (e instanceof PlanConflictError) {
          notify('Plano atualizado em outro aparelho', 'Carregamos a versão mais recente. Se a sua última alteração não aparecer, faça de novo.');
          await reloadRef.current();
        } else { setPlan(prev); notify('Não foi possível salvar', e?.message ?? 'Verifique sua conexão e tente de novo.'); }
        throw e;
      }
    });
    queue.current = job;
    await job;
  }, []);

  /**
   * Depois de registrar treino (à mão ou pelo Strava): domingo a partir das 19h, sem treino pendente no dia,
   * a semana fecha, o plano avalia e a próxima semana é liberada na hora.
   */
  const afterChange = useCallback((st: PlanState): PlanState => {
    const hour = new Date().getHours();
    if (!canCloseWeekEarly(st, today, hour)) return st;
    const r = closeWeeks(st, today, hour);
    notify(r.adapted ? 'Plano readaptado' : 'Semana concluída', r.adapted ? r.state.log[0]?.text ?? '' : 'Sua próxima semana já está liberada na aba Plano.');
    return r.state;
  }, [today]);

  const reload = useCallback(async () => {
    if (authLoading) return;
    if (!userId) { setPlan(null); planId.current = null; savedRef.current = null; setLoading(false); setLoadedFor(null); return; }
    setLoading(true);
    try {
      const stored = await loadActivePlan();
      if (!stored) { setPlan(null); planId.current = null; baseRef.current = null; savedRef.current = null; return; }
      planId.current = stored.id;
      baseRef.current = stored.updatedAt;
      savedRef.current = stored.state;
      const closed = closeWeeks(stored.state, today, new Date().getHours());
      // Manutenção: estende o horizonte quando faltar pouco
      // Manutenção estende o horizonte; planos antigos de quem voltou de pausa ganham os ritmos descontados (uma vez)
      const { state, adapted } = { state: restoreLostMoved(applyDetraining(extendRolling(closed.state, today), today), today), adapted: closed.adapted };
      if (state !== stored.state) await commit(state, stored.state).catch(() => {});
      else setPlan(state);
      if (adapted) notify('Plano readaptado', state.log[0]?.text ?? '');
    } catch (e: any) {
      notify('Erro ao carregar o plano', e?.message ?? '');
    } finally { setLoading(false); setLoadedFor(userId); }
  }, [userId, authLoading, today, commit]);

  reloadRef.current = reload;
  useEffect(() => { reload(); }, [reload]);

  /** Busca as corridas no Strava e marca os treinos correspondentes como feitos. Devolve quantos marcou. */
  // silent (ao abrir o app): lê as corridas guardadas no banco pelo webhook e só consulta o Strava se a última
  // consulta foi há mais de 6 h. Manual ("Sincronizar agora"): consulta o Strava direto.
  const syncStrava = useCallback(async (opts?: { silent?: boolean; lastSyncAt?: string | null }) => {
    const current = planRef.current;
    if (!current || !planId.current) return 0;
    try {
      let acts = opts?.silent ? await loadStoredActivities(current.planStart).catch(() => []) : [];
      if (!opts?.silent || isStale(opts.lastSyncAt ?? null)) {
        try { acts = await stravaSync(current.planStart); } catch (e) { if (!opts?.silent) throw e; } // em silêncio, fica com o que já está no banco
      }
      setOthers(acts.filter(a => !isRun(a)));
      setRuns(acts.filter(isRun));
      const latest = planRef.current ?? current;
      const r = matchActivities(backfillTerrain(latest, acts), acts, today);
      const closed = afterChange(r.state);
      if (closed !== latest) await commit(closed, latest);
      setStrava(await stravaStatus());
      if (!opts?.silent) notify('Strava sincronizado', r.matched.length ? `${r.matched.length} treino(s) marcado(s) como feito(s).` : 'Nenhuma corrida nova para marcar.');
      return r.matched.length;
    } catch (e: any) {
      if (!opts?.silent) notify('Não foi possível sincronizar', e?.message ?? '');
      return 0;
    }
  }, [today, commit]);

  // Ao abrir o app: vê se o Strava está conectado e importa as corridas novas, sem avisos
  useEffect(() => {
    if (!userId || !plan || loading) return;
    let alive = true;
    stravaStatus().then(st => { if (!alive) return; setStrava(st); if (st.connected) syncStrava({ silent: true, lastSyncAt: st.lastSyncAt }); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loading, !!plan]);

  const value: PlanValue = {
    loading: authLoading || loading || loadedFor !== userId, plan, today, reload, strava, syncStrava,
    finishStravaConnect: async (code, scope) => {
      await stravaConnect(code, scope);
      setStrava(await stravaStatus());
      await syncStrava();
    },
    others,
    runs,
    applyStravaFitness: async vdot => { if (plan) { const next = applyFitnessEstimate(plan, today, vdot); await commit(next, plan); notify('Ritmos atualizados', next.log[0]?.text ?? ''); } },
    disconnectStrava: async () => { await stravaDisconnect(); setStrava({ connected: false, athleteName: null, lastSyncAt: null }); },
    create: async p => {
      await archiveActivePlan();
      planId.current = Crypto.randomUUID();
      baseRef.current = null;
      savedRef.current = null;
      await commit(createPlan(p, today), null);
    },
    setStatus: async (id, status, extra) => { if (plan) await commit(afterChange(setSessionStatus(plan, id, status, extra)), plan); },
    move: async (id, toDate) => {
      if (!plan) return null;
      const r = moveSession(plan, id, toDate);
      if (r.error) { notify('Não dá para mover', r.error); return null; }
      await commit(r.state, plan);
      return r.warning;
    },
    setTerrain: async (id, terrain) => { if (plan) await commit(setSessionTerrain(plan, id, terrain), plan); },
    setRealTerrain: async (id, terrain) => { if (plan) await commit(setRealTerrainFn(plan, id, terrain), plan); },
    injury: async input => {
      if (!plan) return;
      const next = registerInjury(plan, today, input);
      await commit(next, plan);
      if (next.injury) recordInjury(planId.current!, next.injury).catch(() => {});
    },
    recovered: async () => { if (plan) await commit(endInjury(plan, today), plan); },
    changeProfile: async (p, message) => { if (plan) await commit(updateProfile(plan, today, p, message), plan); },
    saveRace: async race => { if (plan) await commit(saveRaceFn(plan, today, race), plan); },
    removeRace: async id => { if (plan) await commit(removeRaceFn(plan, today, id), plan); },
    submitTest: async (sessionId, kind, input, apply) => {
      if (!plan) return;
      const already = plan.weeks.flatMap(w => w.sessions).find(x => x.id === sessionId)?.status === 'done';
      const done = already ? plan : setSessionStatus(plan, sessionId, 'done', { realMin: Math.round(input.minutes), realAvgHr: input.avgHr ?? null, source: 'manual' });
      await commit(recordTest(done, kind, input, today, apply, sessionId), plan);
    },
    dropTarget: async () => { if (plan) { const next = dropTargetRace(plan, today); await commit(next, plan); notify('Prova-alvo cancelada', next.log[0]?.text ?? ''); } },
    reset: async () => { await archiveActivePlan(); planId.current = null; savedRef.current = null; setPlan(null); },
  };
  return <PlanCtx.Provider value={value}>{children}</PlanCtx.Provider>;
}

export function usePlan() {
  const v = useContext(PlanCtx);
  if (!v) throw new Error('usePlan fora do PlanProvider');
  return v;
}
