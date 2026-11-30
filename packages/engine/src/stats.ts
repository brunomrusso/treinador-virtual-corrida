import type { AthleteProfile, ISODate, PlanState, Session } from './types.ts';
import { athleteModel } from './model.ts';

/** Duração estimada do treino em minutos, considerando ritmo, tipo e altimetria do terreno escolhido. */
export function estimateMinutes(p: AthleteProfile, s: Session): number {
  const m = athleteModel(p);
  if (s.type === 'race') return m.goalMin ?? m.predicted;
  const easy = (m.paces.E[0] + m.paces.E[1]) / 2;
  const pace = s.type === 'quality' ? (easy + m.paces.T) / 2 : easy;
  const effortKm = s.terrain === 'trail' ? s.km + s.dplus / 100 : s.terrain === 'treadmill' ? s.km + s.dplus / 200 : s.km;
  return effortKm * pace * (s.terrain === 'trail' ? 1.1 : 1);
}

/** "1h15", "45'" */
export function fmtDuration(min: number): string {
  const t = Math.round(min / 5) * 5;
  return t >= 60 ? `${Math.floor(t / 60)}h${String(t % 60).padStart(2, '0')}` : `${t}'`;
}

export interface PlanStats { longestKm: number; doneKm: number; adherence: number | null; totalKm: number }

/** Números do ciclo: maior longão previsto, km feitos, aderência (treinos feitos ÷ treinos que já passaram). */
export function planStats(st: PlanState, today: ISODate): PlanStats {
  const all = st.weeks.flatMap(w => w.sessions).filter(s => s.type !== 'race');
  const past = all.filter(s => s.date < today || s.status !== 'pending');
  const done = all.filter(s => s.status === 'done');
  return {
    longestKm: Math.max(0, ...all.filter(s => s.type === 'long').map(s => s.km)),
    doneKm: Math.round(done.reduce((a, s) => a + (Number(s.realKm) || s.km), 0)),
    adherence: past.length ? Math.round((done.length / past.length) * 100) : null,
    totalKm: Math.round(all.reduce((a, s) => a + s.km, 0)),
  };
}
