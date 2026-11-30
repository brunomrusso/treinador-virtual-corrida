import { diffRows, fromRows, toRows, type Injury, type PlanState } from '@tvc/engine';
import { supabase } from './supabase';

export interface StoredPlan { id: string; state: PlanState; updatedAt: string }

/** O plano foi salvo por outro aparelho depois que este o carregou. */
export class PlanConflictError extends Error { constructor() { super('Seu plano foi alterado em outro aparelho.'); } }

/** Carrega o plano ativo do usuário logado (o RLS garante que só vêm os dados dele). */
export async function loadActivePlan(): Promise<StoredPlan | null> {
  const { data: plan, error } = await supabase.from('plans').select('*').eq('status', 'active').maybeSingle();
  if (error) throw error;
  if (!plan) return null;
  const [weeks, sessions, events] = await Promise.all([
    supabase.from('plan_weeks').select('*').eq('plan_id', plan.id),
    supabase.from('sessions').select('*').eq('plan_id', plan.id),
    supabase.from('plan_events').select('date, kind, text, seq').eq('plan_id', plan.id).order('seq'),
  ]);
  for (const r of [weeks, sessions, events]) if (r.error) throw r.error;
  return { id: plan.id, state: fromRows(plan, weeks.data ?? [], sessions.data ?? [], events.data ?? []), updatedAt: plan.updated_at };
}

/**
 * Grava o plano numa transação. Com `prev` (último estado gravado), manda só o que mudou (save_plan_delta);
 * sem ele, ou se o banco ainda não tiver essa função, grava o estado completo (save_plan_state).
 * `base` é a versão (updated_at) em que este aparelho carregou o plano: se o banco tiver outra, é conflito.
 * Devolve a nova versão.
 */
export async function savePlan(id: string, state: PlanState, base: string | null, prev: PlanState | null = null): Promise<string | null> {
  let { data, error } = await supabase.rpc('save_plan_delta', { ...diffRows(id, prev, state), p_base: base });
  // Banco ainda sem a migration incremental: grava o plano inteiro
  if (error?.code === 'PGRST202') ({ data, error } = await supabase.rpc('save_plan_state', { ...toRows(id, state), p_base: base }));
  // Banco ainda sem a migration de conflito (função antiga, sem p_base)
  if (error?.code === 'PGRST202') ({ data, error } = await supabase.rpc('save_plan_state', toRows(id, state)));
  if (error) {
    if (error.code === '40001' || /conflict/i.test(error.message)) throw new PlanConflictError();
    throw error;
  }
  return (data as string | null) ?? null;
}

/** Arquiva o plano ativo (ao refazer o plano do zero ou começar um novo ciclo). */
export async function archiveActivePlan(): Promise<void> {
  const { error } = await supabase.from('plans').update({ status: 'archived' }).eq('status', 'active');
  if (error) throw error;
}

export async function recordInjury(planId: string, injury: Injury): Promise<void> {
  const { error } = await supabase.from('injuries').insert({
    plan_id: planId, severity: injury.severity, days: injury.days, area: injury.area ?? null,
    start_date: injury.start, return_date: injury.returnDate,
  });
  if (error) throw error;
}
