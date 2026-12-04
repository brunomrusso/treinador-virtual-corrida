import type { AthleteProfile, ISODate, PlanState, Session, ZoneSettings } from './types.ts';
import type { Activity } from './activities.ts';
import { addDays, fmtShort } from './dates.ts';
import { athleteModel, detrainFactor } from './model.ts';
import { fmtTime, paceAt, predictTime } from './pace.ts';
import { currentWeek, regenerate } from './plan.ts';
import { generateWeeks } from './generate.ts';

const LEVEL_NAME = { ini: 'iniciante', int: 'intermediário', adv: 'avançado' } as const;
const fmtPace = (v: number) => { const mm = Math.floor(v), ss = Math.round((v - mm) * 60); return ss === 60 ? `${mm + 1}:00` : `${mm}:${String(ss).padStart(2, '0')}`; };

/** De onde vem o nível usado nos ritmos, em uma frase (para mostrar junto do limiar). */
export function fitnessLabel(p: AthleteProfile): { text: string; calibrated: boolean } {
  const months = Number(p.monthsOff) || 0;
  const pause = detrainFactor(p) < 1 ? ` · descontada a pausa de ${months} ${months === 1 ? 'mês' : 'meses'}` : '';
  if (p.fitnessSource === 'test' && p.fitnessDate) return { text: `Do teste de avaliação em ${fmtShort(p.fitnessDate)}`, calibrated: true };
  if (p.fitnessSource === 'race' && p.fitnessDate) return { text: `Da prova em ${fmtShort(p.fitnessDate)}`, calibrated: true };
  if (p.fitnessSource === 'strava' && p.fitnessDate) return { text: `Estimado pelas suas corridas no Strava em ${fmtShort(p.fitnessDate)}`, calibrated: true };
  if (p.recentTime && p.recentDist) return { text: `Da sua marca de ${String(p.recentDist).replace('.', ',')} km informada no cadastro${pause}`, calibrated: !pause };
  return { text: `Estimado pelo nível (${LEVEL_NAME[p.level]})${pause} · faça um teste para calibrar`, calibrated: false };
}

/** FC máxima conhecida ou deduzida das zonas (exame, teste de 30 min). */
function knownMaxHr(z?: ZoneSettings): number | null {
  if (z?.maxHr) return z.maxHr;
  if (z?.vt2Hr) return Math.round(z.vt2Hr / 0.9);
  if (z?.lthr) return Math.round(z.lthr / 0.89);
  return null;
}

/**
 * Estima o nível (VDOT) pelas corridas de rua das últimas 6 semanas que têm FC:
 * custo de O2 do ritmo (fórmula de Daniels) ÷ fração do VO2máx pela FC (Swain: %VO2máx ≈ (%FCmáx − 0,37) / 0,64).
 * Usa corridas de 3 km+, sem muito desnível, entre 70% e 95% da FC máxima; precisa de pelo menos 3. Devolve a mediana.
 */
export function estimateVdotFromRuns(acts: Activity[], zones: ZoneSettings | undefined, today: ISODate): { vdot: number; runs: number } | null {
  const max = knownMaxHr(zones);
  if (!max) return null;
  const from = addDays(today, -42);
  const vals = acts
    .filter(a => a.sportType === 'Run' && a.date >= from && a.date <= today && a.km >= 3 && a.movingMin > 0 && a.avgHr && a.elevGain / a.km < 15)
    .map(a => {
      const pct = a.avgHr! / max;
      if (pct < 0.7 || pct > 0.95) return null;
      const v = (a.km * 1000) / a.movingMin; // m/min
      const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
      return vo2 / ((pct - 0.37) / 0.64);
    })
    .filter((x): x is number => x != null && isFinite(x) && x > 20 && x < 85)
    .sort((a, b) => a - b);
  if (vals.length < 3) return null;
  const mid = vals.length >> 1;
  const vdot = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
  return { vdot: Math.round(vdot * 10) / 10, runs: vals.length };
}

/** Sugestão para mostrar: só quando o nível atual não foi medido e a estimativa difere em 2+ pontos. */
export function stravaFitnessSuggestion(st: PlanState, acts: Activity[], today: ISODate) {
  const label = fitnessLabel(st.profile);
  if (label.calibrated) return null;
  const est = estimateVdotFromRuns(acts, st.profile.zones, today);
  if (!est) return null;
  const now = athleteModel(st.profile).vdot;
  if (Math.abs(est.vdot - now) < 2) return null;
  return { ...est, thresholdNow: paceAt(now, 0.88), thresholdNew: paceAt(est.vdot, 0.88) };
}

/** Usa a estimativa do Strava como marca (equivale a uma prova de 5 km) e recalcula os ritmos daqui para frente. */
export function applyFitnessEstimate(st: PlanState, today: ISODate, vdot: number): PlanState {
  const before = athleteModel(st.profile).paces.T;
  const profile: AthleteProfile = { ...st.profile, recentDist: 5, recentTime: fmtTime(predictTime(vdot, 5)), fitnessSource: 'strava', fitnessDate: today, detrainNoted: true };
  const after = athleteModel(profile).paces.T;
  return regenerate({ ...st, profile }, today, { kind: 'adapted', text: `Nível estimado pelas suas corridas no Strava: limiar de ${fmtPace(before)} para ${fmtPace(after)}/km. Ritmos atualizados nos próximos treinos; o teste de avaliação continua calibrando.` });
}

/**
 * Planos criados antes do desconto da pausa: recalcula os ritmos uma vez e avisa.
 * Não faz nada se não houver pausa a descontar ou se já foi feito.
 */
export function applyDetraining(st: PlanState, today: ISODate): PlanState {
  const p = st.profile;
  if (p.detrainNoted || detrainFactor(p) >= 1) return st;
  const m = athleteModel(p), before = paceAt(m.baseVdot, 0.88);
  const months = Number(p.monthsOff) || 0;
  return regenerate({ ...st, profile: { ...p, detrainNoted: true } }, today, { kind: 'adapted', text: `Ritmos ajustados à sua pausa de ${months} ${months === 1 ? 'mês' : 'meses'}: limiar de ${fmtPace(before)} para ${fmtPace(m.paces.T)}/km, treinos leves mais folgados. O teste de avaliação recalibra quando você fizer.` });
}

/**
 * Conserto único: o ajuste da pausa (versão de 04/12/2026) podia apagar um treino da semana atual
 * que tinha sido mudado para um dia ainda por vir. Recoloca o treino que falta, hoje se o dia estiver livre.
 */
export function restoreLostMoved(st: PlanState, today: ISODate): PlanState {
  if (st.profile.movesRepaired) return st;
  const profile = { ...st.profile, movesRepaired: true };
  const wk = currentWeek(st, today);
  const hit = wk && st.log.some(l => l.date >= wk.start && l.text.startsWith('Ritmos ajustados à sua pausa'));
  if (!wk || !hit) return { ...st, profile };
  const gen = generateWeeks(st.profile, { planStart: st.planStart, from: wk.start, startVolume: wk.target, injury: st.injury, revision: st.revision, races: st.races }).weeks[0];
  if (!gen || gen.start !== wk.start) return { ...st, profile };
  // quantos treinos de cada tipo faltam na semana em relação ao que o plano gera
  const missing = new Map<string, number>();
  for (const g of gen.sessions) missing.set(g.type, (missing.get(g.type) ?? 0) + 1);
  for (const s of wk.sessions) missing.set(s.type, (missing.get(s.type) ?? 0) - 1);
  const add: Session[] = [];
  for (const g of gen.sessions) {
    if ((missing.get(g.type) ?? 0) <= 0 || g.date >= today || g.type === 'race' || wk.sessions.some(s => s.date === g.date)) continue;
    missing.set(g.type, (missing.get(g.type) ?? 0) - 1);
    const free = !wk.sessions.some(s => s.date === today) && !add.some(a => a.date === today);
    add.push({ ...g, id: `${g.id}-r`, date: free ? today : g.date, moved: free || undefined });
  }
  if (!add.length) return { ...st, profile };
  const weeks = st.weeks.map(w => (w.start !== wk.start ? w : { ...w, sessions: [...w.sessions, ...add].sort((a, b) => (a.date < b.date ? -1 : 1)) }));
  return { ...st, profile, weeks, log: [{ date: today, kind: 'info', text: 'Recolocamos na semana um treino que tinha sumido ao ajustar os ritmos da pausa. Desculpe pelo susto.' }, ...st.log] };
}
