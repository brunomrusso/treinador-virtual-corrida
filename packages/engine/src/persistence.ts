import type { AthleteProfile, Injury, PlanEvent, PlanState, Race, Session, Terrain, TestResult, Week } from './types.ts';

/** Formato das linhas no banco (Supabase/Postgres). */
export interface PlanRow {
  id: string; status?: string; athlete_profile: AthleteProfile; plan_start: string; revision: number;
  evaluated: string[]; injury: Injury | null; warnings: string[]; tests?: TestResult[] | null; races?: Race[] | null;
}
export interface WeekRow { idx: number; start_date: string; phase: number; target_km: number; planned_km: number; dplus: number; recovery: boolean; paused: boolean }
export interface SessionRow {
  id: string; date: string; type: Session['type']; hard: boolean; title: string; km: number; dplus: number;
  steps: string[]; status: Session['status']; real_km: number | null; rpe: number | null; moved: boolean;
  terrain?: Terrain | null; variants?: Session['variants'] | null;
  real_min?: number | null; real_dplus?: number | null; feeling?: Session['feeling']; note?: string | null;
  source?: Session['source']; activity_ids?: number[] | null; real_avg_hr?: number | null; test?: Session['test']; race_id?: string | null;
  real_terrain?: Terrain | null; terrain_guess?: Terrain | null;
}
export interface EventRow { date: string; kind: PlanEvent['kind']; text: string; seq?: number }

/** Estado do motor → payload da função save_plan_state. */
export function toRows(planId: string, st: PlanState) {
  const plan: PlanRow = { id: planId, athlete_profile: st.profile, plan_start: st.planStart, revision: st.revision, evaluated: st.evaluated, injury: st.injury, warnings: st.warnings, tests: st.tests ?? [], races: st.races ?? [] };
  const weeks: WeekRow[] = st.weeks.map(w => ({ idx: w.i, start_date: w.start, phase: w.phase, target_km: w.target, planned_km: w.planned, dplus: w.dplus, recovery: w.recovery, paused: w.paused }));
  const sessions: SessionRow[] = st.weeks.flatMap(w => w.sessions.map(s => ({
    id: s.id, date: s.date, type: s.type, hard: s.hard, title: s.title, km: s.km, dplus: s.dplus, steps: s.steps,
    status: s.status, real_km: s.realKm ?? null, rpe: s.rpe ?? null, moved: !!s.moved,
    terrain: s.terrain ?? null, variants: s.variants ?? null,
    real_min: s.realMin ?? null, real_dplus: s.realDplus ?? null, feeling: s.feeling ?? null, note: s.note ?? null,
    source: s.source ?? null, activity_ids: s.activityIds ?? null, real_avg_hr: s.realAvgHr ?? null, test: s.test ?? null, race_id: s.raceId ?? null,
    real_terrain: s.realTerrain ?? null, terrain_guess: s.terrainGuess ?? null,
  })));
  const events: EventRow[] = st.log.map(e => ({ date: e.date, kind: e.kind, text: e.text }));
  return { p_plan: plan, p_weeks: weeks, p_sessions: sessions, p_events: events };
}

export interface PlanDelta {
  p_plan: PlanRow; p_weeks: WeekRow[]; p_sessions: SessionRow[];
  p_del_weeks: number[]; p_del_sessions: string[];
  /** null = eventos não mudaram */
  p_events: EventRow[] | null;
}

/**
 * Só o que mudou entre o último estado gravado (`prev`) e o novo: semanas e treinos alterados ou novos,
 * ids removidos e, se mudaram, os avisos. Sem `prev` (plano novo), manda tudo.
 */
export function diffRows(planId: string, prev: PlanState | null, next: PlanState): PlanDelta {
  const n = toRows(planId, next);
  if (!prev) return { p_plan: n.p_plan, p_weeks: n.p_weeks, p_sessions: n.p_sessions, p_del_weeks: [], p_del_sessions: [], p_events: n.p_events };
  const o = toRows(planId, prev);
  const oldW = new Map(o.p_weeks.map(w => [w.idx, JSON.stringify(w)]));
  const oldS = new Map(o.p_sessions.map(x => [x.id, JSON.stringify(x)]));
  const newW = new Set(n.p_weeks.map(w => w.idx)), newS = new Set(n.p_sessions.map(x => x.id));
  return {
    p_plan: n.p_plan,
    p_weeks: n.p_weeks.filter(w => oldW.get(w.idx) !== JSON.stringify(w)),
    p_sessions: n.p_sessions.filter(x => oldS.get(x.id) !== JSON.stringify(x)),
    p_del_weeks: o.p_weeks.map(w => w.idx).filter(i => !newW.has(i)),
    p_del_sessions: o.p_sessions.map(x => x.id).filter(id => !newS.has(id)),
    p_events: JSON.stringify(o.p_events) === JSON.stringify(n.p_events) ? null : n.p_events,
  };
}

/** Linhas do banco → estado do motor. Postgres devolve numeric como string; por isso o Number(). */
export function fromRows(plan: PlanRow, weeks: WeekRow[], sessions: SessionRow[], events: EventRow[]): PlanState {
  const ws: Week[] = [...weeks].sort((a, b) => a.idx - b.idx).map(w => ({
    i: w.idx, start: w.start_date, phase: w.phase as Week['phase'], target: Number(w.target_km), planned: Number(w.planned_km),
    dplus: w.dplus, recovery: w.recovery, paused: w.paused, sessions: [],
  }));
  for (const s of [...sessions].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const w = ws.find(w => w.start <= s.date && s.date <= addDaysISO(w.start, 6));
    if (!w) continue;
    w.sessions.push({ id: s.id, date: s.date, type: s.type, hard: s.hard, title: s.title, km: Number(s.km), dplus: s.dplus, steps: s.steps, status: s.status, realKm: s.real_km == null ? null : Number(s.real_km), rpe: s.rpe, moved: s.moved, ...(s.terrain ? { terrain: s.terrain } : {}), ...(s.variants ? { variants: s.variants } : {}),
      realMin: s.real_min == null ? null : Number(s.real_min), realDplus: s.real_dplus ?? null, feeling: s.feeling ?? null, note: s.note ?? null,
      source: s.source ?? null, activityIds: s.activity_ids ? s.activity_ids.map(Number) : null,
      realAvgHr: s.real_avg_hr ?? null, ...(s.test ? { test: s.test } : {}), ...(s.race_id ? { raceId: s.race_id } : {}),
      realTerrain: s.real_terrain ?? null, terrainGuess: s.terrain_guess ?? null });
  }
  return {
    profile: plan.athlete_profile, planStart: plan.plan_start, revision: plan.revision, weeks: ws,
    // junta avisos repetidos (mesmo dia e mesmo texto), inclusive os gravados antes dessa regra existir
    log: [...events].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).map(e => ({ date: e.date, kind: e.kind, text: e.text }))
      .filter((e, i, arr) => arr.findIndex(x => x.date === e.date && x.text === e.text) === i),
    evaluated: plan.evaluated ?? [], injury: plan.injury, warnings: plan.warnings ?? [], tests: plan.tests ?? [], races: plan.races ?? [],
  };
}

function addDaysISO(s: string, n: number) {
  const [y, m, d] = s.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
