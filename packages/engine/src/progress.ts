import type { ISODate, PlanState, Session, TestKind } from './types.ts';
import { addDays } from './dates.ts';
import { athleteModel } from './model.ts';
import { paceAt } from './pace.ts';
import { estimateMinutes } from './stats.ts';

export interface WeekProgress {
  i: number; start: ISODate;
  /** km planejados (sem contar a prova) e km feitos (reais quando informados) */
  planned: number; done: number;
  sessions: number; doneCount: number;
  /** Semana já terminou */
  finished: boolean; current: boolean; paused: boolean;
  /** Cumpriu o plano: ≥ 80% dos treinos ou ≥ 80% dos km */
  complete: boolean;
}
export interface TestPoint { date: ISODate; kind: TestKind; vdot: number; thresholdPace: number; applied: boolean }
export interface Progress {
  weeks: WeekProgress[];
  /** Semanas seguidas cumpridas até agora (pausa por lesão não quebra nem conta) */
  streak: number; bestStreak: number;
  doneKm: number; doneMin: number; doneDplus: number; doneCount: number;
  longestRunKm: number;
  tests: TestPoint[];
  /** Ritmo de limiar atual (min/km) e variação desde o primeiro teste (%; positivo = mais rápido) */
  thresholdPace: number; thresholdChangePct: number | null;
}

const COMPLETE = 0.8;
const kmOf = (s: Session) => Number(s.realKm) || s.km;

/** Números da aba Evolução: semanas até hoje (planejado × feito), sequência de semanas cumpridas, totais e testes. */
export function progress(st: PlanState, today: ISODate): Progress {
  const weeks: WeekProgress[] = st.weeks.filter(w => w.start <= today).map(w => {
    const train = w.sessions.filter(s => s.type !== 'race');
    const done = w.sessions.filter(s => s.status === 'done');
    const planned = train.reduce((a, s) => a + s.km, 0);
    const doneKm = done.reduce((a, s) => a + kmOf(s), 0);
    const finished = addDays(w.start, 6) < today;
    const ratioCount = train.length ? done.filter(s => s.type !== 'race').length / train.length : 0;
    const ratioKm = planned ? doneKm / planned : 0;
    return {
      i: w.i, start: w.start, planned: Math.round(planned * 10) / 10, done: Math.round(doneKm * 10) / 10,
      sessions: train.length, doneCount: done.length, finished, current: !finished,
      paused: w.paused || train.length === 0, complete: train.length > 0 && (ratioCount >= COMPLETE || ratioKm >= COMPLETE),
    };
  });

  let run = 0, best = 0;
  for (const w of weeks) {
    if (w.paused) continue;
    if (w.complete) { run++; best = Math.max(best, run); }
    else if (w.finished) run = 0; // a semana em andamento só conta quando cumprida; não quebra a sequência
  }

  const done = st.weeks.flatMap(w => w.sessions).filter(s => s.status === 'done');
  const tests: TestPoint[] = [...(st.tests ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1))
    .map(t => ({ date: t.date, kind: t.kind, vdot: t.vdot, thresholdPace: paceAt(t.vdot, 0.88), applied: t.applied }));
  const thresholdPace = athleteModel(st.profile).paces.T;
  const first = tests[0]?.thresholdPace;
  return {
    weeks, streak: run, bestStreak: best,
    doneKm: Math.round(done.reduce((a, s) => a + kmOf(s), 0)),
    doneMin: Math.round(done.reduce((a, s) => a + (Number(s.realMin) || estimateMinutes(st.profile, s)), 0)),
    doneDplus: Math.round(done.reduce((a, s) => a + (Number(s.realDplus) || (s.terrain === 'road' ? 0 : s.dplus) || 0), 0)),
    doneCount: done.length,
    longestRunKm: Math.max(0, ...done.map(kmOf)),
    tests, thresholdPace,
    thresholdChangePct: first && tests.length > 1 ? Math.round(((first - tests[tests.length - 1].thresholdPace) / first) * 1000) / 10 : null,
  };
}
