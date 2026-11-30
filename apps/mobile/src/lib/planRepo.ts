import { fromRows, toRows, type Injury, type PlanState } from '@tvc/engine';
import { supabase } from './supabase';

export interface StoredPlan { id: string; state: PlanState }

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
  return { id: plan.id, state: fromRows(plan, weeks.data ?? [], sessions.data ?? [], events.data ?? []) };
}

/** Grava o estado completo do plano numa transação (função save_plan_state no banco). */
export async function savePlan(id: string, state: PlanState): Promise<void> {
  const { error } = await supabase.rpc('save_plan_state', toRows(id, state));
  if (error) throw error;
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
