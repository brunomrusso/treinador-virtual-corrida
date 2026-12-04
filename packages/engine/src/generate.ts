import type { AthleteProfile, Injury, ISODate, Race, Session, Week } from './types.ts';
import { addDays, diffDays, mondayOf } from './dates.ts';
import { athleteModel, clamp, half, phaseOf, weekLayout, type AthleteModel } from './model.ts';
import { easyRun, longRun, qualityWorkout, raceDay, startSession, testWorkout, timeTrial, type Workout } from './workouts.ts';
import { endsInTimeTrial, isRolling } from './goals.ts';
import { testKindFor } from './zones.ts';
import { applyRaces } from './races.ts';
import { defaultTerrain, trailVariants } from './terrain.ts';

const LONG_SHARE: Record<number, number> = { 1: 1, 2: 0.55, 3: 0.4, 4: 0.33, 5: 0.3, 6: 0.28, 7: 0.26 };
const TAPER_CURVE: Record<number, number[]> = { 1: [0.5], 2: [0.7, 0.45], 3: [0.75, 0.6, 0.4] };
const INJ_FACTOR = { leve: 0.8, moderada: 0.65, grave: 0.5 } as const;
const INJ_NO_QUALITY_WEEKS = { leve: 0, moderada: 1, grave: 2 } as const;
const r10 = (v: number) => Math.round(v / 10) * 10;
/** Em ultras o longão pesa mais no volume, crescendo na fase específica (o "tempo de pé" é o que mais conta). */
const ultraLongShare = (raceKm: number, phase: number) => (raceKm > 50 ? [0.4, 0.45, 0.5, 0.45] : [0.38, 0.4, 0.42, 0.4])[phase];

export interface GenerateContext {
  planStart: ISODate;
  /** Gera sessões a partir desta data (inclusive) */
  from: ISODate;
  /** Volume (km) da semana que contém `from` */
  startVolume: number;
  injury?: Injury | null;
  revision: number;
  /** Provas B/C do ciclo */
  races?: Race[];
}

export interface GenerateResult { weeks: Week[]; model: AthleteModel; totalWeeks: number }

/**
 * Gera as semanas do ciclo, da semana que contém `ctx.from` até a semana da prova.
 * Função pura: mesma entrada → mesma saída.
 */
export function generateWeeks(p: AthleteProfile, ctx: GenerateContext): GenerateResult {
  const m = athleteModel(p);
  const planMon = mondayOf(ctx.planStart), raceMon = mondayOf(p.raceDate);
  const N = diffDays(planMon, raceMon) / 7 + 1;
  const slots = weekLayout(p);
  const n = slots.length;
  // Manutenção: sem polimento nem prova; as fases se alternam em blocos de 4 semanas
  const rolling = isRolling(p);
  const taper = rolling ? 0 : Math.min(m.taper, Math.max(1, N - 1));
  const k = Math.max(0, Math.floor(diffDays(planMon, ctx.from) / 7));

  const inj = ctx.injury && ctx.injury.returnDate > ctx.from ? ctx.injury : null;
  const injFactor = inj ? INJ_FACTOR[inj.severity] : 1;
  const retW = inj ? Math.floor(diffDays(planMon, inj.returnDate) / 7) : -1;
  const noQ = inj ? INJ_NO_QUALITY_WEEKS[inj.severity] : -1;

  const peak = rolling ? Math.max(8, Number(p.maintainKm) || m.startVolume) : Math.max(m.peak, Math.min(ctx.startVolume, m.peak * 1.15));
  let build = ctx.startVolume, maxBuild = ctx.startVolume;
  let longBase = Math.max(m.longStart, ctx.startVolume * 0.35, 4);
  const weeks: Week[] = [];

  for (let i = k; i < N; i++) {
    const phase = rolling ? (i < 3 ? 0 : (Math.floor((i - 3) / 4) % 2 === 0 ? 1 : 2)) : phaseOf(i, N, taper);
    const start = addDays(planMon, i * 7);
    const isRaceWeek = !rolling && i === N - 1;
    let vol: number, recovery = false;

    if (inj && i < retW) vol = 0;
    else if (phase === 3) vol = maxBuild * TAPER_CURVE[taper][i - (N - taper)];
    else {
      if (inj && i === retW) build = Math.max(6, ctx.startVolume * injFactor);
      else if (i > k) {
        if (i % 4 === 3 && N - taper - i > 1 && !(inj && i - retW < 3)) recovery = true;
        else {
          const g = m.returning && build < m.returnTarget ? m.returnGrowth : m.growth;
          build = Math.min(peak, build + Math.max(build * g, m.minStep));
        }
      }
      vol = recovery ? build * 0.75 : build;
      maxBuild = Math.max(maxBuild, build);
    }

    const skipQ = !!inj && i >= retW && i - retW < noQ;
    const softQ = p.level === 'ini' || (!!inj && i >= retW && i - retW === noQ);
    const dTarget = m.trail ? vol * m.dplusPerKm * [0.5, 0.8, 1, 0.5][phase] : 0;
    const sessions: Session[] = [];
    const mk = (date: ISODate, type: Session['type'], w: Workout, hard: boolean, dplus: number): Session => {
      const base: Session = {
        id: `r${ctx.revision}-${date}-${type}`, date, type, hard, title: w.title, km: w.km,
        dplus: w.dplus ?? dplus, steps: w.steps, status: 'pending', ...(w.test ? { test: w.test } : {}),
      };
      if (!m.trail || !w.kind) return base;
      // Trail: guarda as versões trilha/esteira/rua e começa pelo terreno disponível naquele dia
      const variants = trailVariants(p, m, { kind: w.kind, title: w.title, km: w.km, dplus, phase, wu: w.wu, cd: w.cd, runWalk: w.runWalk ? w.steps : undefined });
      const terrain = defaultTerrain(p, date);
      return { ...base, ...variants[terrain], terrain, variants };
    };

    if (vol > 0) {
      const longCap = Math.min(m.maxLong, longBase + m.longStep * (i - k + 1));
      let longKm = half(clamp(vol * Math.max(LONG_SHARE[n] ?? 0.3, m.ref >= 42.2 ? 0.32 : 0, m.trail && m.raceKm > 30 ? ultraLongShare(m.raceKm, phase) : 0), 3, longCap));
      if (recovery) longKm = half(longKm * 0.8);
      let used = longKm, rot = 0;
      const qs = new Map<number, Workout>();
      // Teste de avaliação: na semana de recuperação a cada 8 semanas (descansado) e, sem prova recente, na 1ª semana
      // Quem volta de pausa não testa na 1ª semana (estaria destreinado e o teste sairia baixo): testa na 1ª recuperação
      const baseline = !p.recentTime && p.level !== 'ini' && N > 8 && (m.returning ? recovery && i === 3 : i === 0 && k === 0);
      const testWeek = phase < 3 && i < N - taper - 1 && ((recovery && i % 8 === 7) || baseline);
      let testPlaced = false;
      for (const s of slots) if (s.role === 'q' && !skipQ) {
        const w = testWeek && !testPlaced ? testWorkout(p, m, testKindFor(p))
          : qualityWorkout(p, m, phase, i + rot++, (vol - longKm) / Math.max(1, n - 1), softQ || recovery);
        if (w.test) testPlaced = true;
        qs.set(s.d, w); used += w.km;
      }
      const qMax = Math.max(0, ...[...qs.values()].map(w => w.km));
      if (!recovery && longKm < qMax) longKm = half(Math.min(longCap + 2, qMax + 1));
      const eCount = n - 1 - qs.size;
      const eKm = eCount ? half(Math.max(3, (vol - used) / eCount)) : 0;

      for (const s of slots) {
        const date = addDays(start, s.d);
        if (date < ctx.from || date < ctx.planStart) continue;
        if (inj && date < inj.returnDate) continue;
        if (isRaceWeek && date >= p.raceDate) continue;
        if (p.goal === 'start') {
          // Começar a correr: só corrida/caminhada progressiva (sem treino de qualidade); véspera do desafio livre
          if (isRaceWeek && diffDays(date, p.raceDate) <= 1) continue;
          const longer = s.role === 'long' && !isRaceWeek;
          sessions.push(mk(date, longer ? 'long' : 'easy', startSession(m, i, N, longer), false, 0));
          continue;
        }
        if (isRaceWeek) {
          const before = diffDays(date, p.raceDate);
          if (before <= 1) continue;
          if (before <= 3 && !sessions.some(x => x.type === 'quality')) sessions.push(mk(date, 'quality', qualityWorkout(p, m, 3, 0, 4, p.level === 'ini'), true, 0));
          else sessions.push(mk(date, 'easy', easyRun(p, m, half(Math.min(eKm || 5, 6)), vol, 0), false, 0));
        } else if (s.role === 'long') {
          const d = r10(dTarget * 0.6);
          sessions.push(mk(date, 'long', longRun(p, m, longKm, phase, d), longKm >= 14, d));
        } else if (qs.has(s.d)) {
          sessions.push(mk(date, 'quality', qs.get(s.d)!, true, m.trail ? r10(dTarget * 0.3) : 0));
        } else {
          const d = r10(dTarget * 0.1);
          sessions.push(mk(date, 'easy', easyRun(p, m, eKm, vol, d), false, d));
        }
      }
      if (isRaceWeek) sessions.push(mk(p.raceDate, 'race', endsInTimeTrial(p) ? timeTrial(p, m) : raceDay(p, m), true, endsInTimeTrial(p) ? 0 : m.dplus));
      if (sessions.some(x => x.type === 'long') && longKm > longBase) longBase = longKm;
    }

    const planned = sessions.reduce((a, s) => a + (s.type === 'race' ? 0 : s.km), 0);
    weeks.push({ i, start, phase, target: p.goal === 'start' ? Math.round(planned) : Math.round(vol), recovery, paused: vol === 0, dplus: Math.round(dTarget), planned: half(planned), sessions });
  }
  if (ctx.races?.length) applyRaces(p, m, weeks, ctx.races, ctx.from, ctx.revision);
  return { weeks, model: m, totalWeeks: N };
}
