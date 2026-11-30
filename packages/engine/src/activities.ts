import type { ISODate, PlanState, Session } from './types.ts';
import { diffDays } from './dates.ts';
import { setSessionStatus } from './plan.ts';

/** Atividade realizada, já normalizada (vinda do Strava ou de outro serviço). */
export interface Activity {
  id: number;
  date: ISODate;          // data local da atividade
  name?: string;
  sportType: string;      // Run, TrailRun, VirtualRun...
  km: number;
  movingMin: number;
  elevGain: number;       // m
  avgHr?: number | null;  // FC média (bpm), se o relógio mediu
}

export const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];

export interface MatchResult { state: PlanState; matched: { sessionId: string; activityIds: number[] }[]; unmatched: Activity[] }

/**
 * Casa corridas realizadas com os treinos do plano e marca como feitos.
 * - Mesmo dia primeiro; senão, um treino pendente até 1 dia antes/depois (quem trocou o dia sem avisar).
 * - Várias corridas no mesmo dia somam (ex.: dois períodos).
 * - Nunca sobrescreve um treino que o atleta marcou à mão nem reaproveita uma atividade já usada.
 */
export function matchActivities(st: PlanState, activities: Activity[], today: ISODate): MatchResult {
  const used = new Set(st.weeks.flatMap(w => w.sessions).flatMap(s => s.activityIds ?? []));
  const runs = activities.filter(a => RUN_TYPES.includes(a.sportType) && !used.has(a.id) && a.date <= today && a.date >= st.planStart);
  const byDate = new Map<ISODate, Activity[]>();
  for (const a of runs) byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);

  let state = st;
  const matched: MatchResult['matched'] = [];
  const unmatched: Activity[] = [];
  const sessions = () => state.weeks.flatMap(w => w.sessions);
  const open = (s: Session) => s.status !== 'done';

  for (const [date, acts] of [...byDate.entries()].sort()) {
    const candidates = sessions().filter(s => open(s) && Math.abs(diffDays(s.date, date)) <= 1)
      .sort((a, b) => Math.abs(diffDays(a.date, date)) - Math.abs(diffDays(b.date, date)));
    const target = candidates[0];
    if (!target) { unmatched.push(...acts); continue; }
    const km = Math.round(acts.reduce((x, a) => x + a.km, 0) * 10) / 10;
    state = setSessionStatus(state, target.id, 'done', {
      realKm: km,
      realMin: Math.round(acts.reduce((x, a) => x + a.movingMin, 0)),
      realDplus: Math.round(acts.reduce((x, a) => x + a.elevGain, 0)),
      realAvgHr: (() => { const w = acts.filter(a => a.avgHr); const t = w.reduce((x, a) => x + a.movingMin, 0); return t ? Math.round(w.reduce((x, a) => x + a.avgHr! * a.movingMin, 0) / t) : null; })(),
      source: 'strava', activityIds: acts.map(a => a.id),
    });
    matched.push({ sessionId: target.id, activityIds: acts.map(a => a.id) });
  }
  return { state, matched, unmatched };
}
