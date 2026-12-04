import type { AthleteProfile, ISODate, Level } from './types.ts';
import { diffDays, mondayOf } from './dates.ts';
import { fmtTime, paceAt, parseTime, predictTime, vdotFrom } from './pace.ts';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Arredonda para 0,5 km */
export const half = (v: number) => Math.round(v * 2) / 2;

const LV: Record<Level, 0 | 1 | 2> = { ini: 0, int: 1, adv: 2 };
export const DEFAULT_VDOT: Record<Level, number> = { ini: 30, int: 40, adv: 50 };
export const DEFAULT_VOLUME: Record<Level, number> = { ini: 8, int: 25, adv: 45 };
type Ref = 5 | 10 | 21.1 | 42.2;
const PEAK: Record<Ref, [number, number, number]> = { 5: [20, 35, 55], 10: [25, 45, 65], 21.1: [35, 55, 75], 42.2: [45, 70, 95] };
const MAX_LONG: Record<Ref, number> = { 5: 12, 10: 16, 21.1: 22, 42.2: 34 };
const TAPER: Record<Ref, number> = { 5: 1, 10: 1, 21.1: 2, 42.2: 3 };
const MIN_WEEKS: Record<Ref, number> = { 5: 4, 10: 6, 21.1: 8, 42.2: 12 };
export const PHASES = ['Base', 'Construção', 'Específico', 'Polimento'] as const;

export interface Paces { E: [number, number]; M: number; T: number; I: number; R: number; P: number }
export interface AthleteModel {
  vdot: number; baseVdot: number; detrain: number; trail: boolean; raceKm: number; dplus: number; effortKm: number; ref: Ref;
  predicted: number; goalMin: number | null; paces: Paces; peak: number; maxLong: number;
  taper: number; minWeeks: number; growth: number; dplusPerKm: number;
  /** Corredor com histórico voltando de pausa: começa baixo e sobe mais rápido até perto do volume habitual */
  returning: boolean; returnGrowth: number; returnTarget: number; minStep: number;
  /** Ponto de partida e crescimento semanal do longão */
  longStart: number; longStep: number;
  startVolume: number;
}

/** Quanto do condicionamento sobra depois da pausa (1 = nada a descontar). */
export function detrainFactor(p: AthleteProfile): number {
  const months = Number(p.monthsOff) || 0;
  return months > 0 && !p.fitnessDate ? Math.max(0.85, 1 - 0.03 * months) : 1;
}

export function athleteModel(p: AthleteProfile): AthleteModel {
  const rt = parseTime(p.recentTime), rd = Number(p.recentDist);
  const baseVdot = rt && rd ? clamp(vdotFrom(rd, rt), 22, 80) : DEFAULT_VDOT[p.level];
  // Pausa: ~3% de condicionamento a menos por mês parado (até 15%), até registrar um teste/prova depois da volta
  const detrain = detrainFactor(p);
  const vdot = Math.round(baseVdot * detrain * 10) / 10;
  const trail = p.mode === 'trail';
  const raceKm = trail ? Number(p.trailKm) : Number(p.goalDist);
  const dplus = trail ? Number(p.trailDplus) || 0 : 0;
  const effortKm = raceKm + dplus / 100; // km-esforço: 100 m D+ ≈ 1 km plano
  const ref: Ref = trail ? (raceKm <= 25 ? 21.1 : 42.2) : (Number(p.goalDist) as Ref);
  const predicted = predictTime(vdot, trail ? effortKm : raceKm) * (trail ? 1.12 : 1);
  const goalMin = parseTime(p.goalTime);
  const P = (goalMin || predicted) / (trail ? effortKm : raceKm);
  const paces: Paces = { E: [paceAt(vdot, 0.74), paceAt(vdot, 0.65)], M: paceAt(vdot, 0.82), T: paceAt(vdot, 0.88), I: paceAt(vdot, 0.975), R: paceAt(vdot, 1.05), P };
  // Exame ergoespirométrico com velocidades dos limiares: elas mandam no ritmo leve (1º limiar) e no limiar (2º)
  const z = p.zones;
  if (z?.hrSource === 'lab') {
    if (Number(z.vt1Kmh) > 4) { const v1 = 60 / Number(z.vt1Kmh); paces.E = [v1 * 1.02, v1 * 1.15]; }
    if (Number(z.vt2Kmh) > 4) paces.T = 60 / Number(z.vt2Kmh);
  }
  let peak = PEAK[ref][LV[p.level]];
  if (trail && raceKm > 50) peak = [55, 75, 95][LV[p.level]];
  const years = Number(p.years) || 0, past = Number(p.pastWeeklyKm) || 0, now = Number(p.weeklyKm) || 0;
  const experienced = years >= 5 || past >= 40;
  peak = Math.min(peak, p.daysPerWeek * ([11, 15, 19][LV[p.level]] + (experienced ? 3 : 0)));
  // Com histórico, o pico pode chegar perto do volume que a pessoa já sustentou
  if (past) peak = Math.max(peak, Math.min(past, p.daysPerWeek * 22));
  let maxLong = trail ? Math.min(Math.max(14, raceKm * 0.7), 40) : MAX_LONG[ref];
  if (!trail && p.level === 'adv' && ref >= 42.2) maxLong = 35;
  const taper = trail ? (raceKm <= 30 ? 2 : 3) : TAPER[ref];
  const minWeeks = (trail ? (raceKm <= 25 ? 8 : 12) : MIN_WEEKS[ref]) + (p.level === 'ini' ? 4 : 0);
  let growth = [0.07, 0.08, 0.1][LV[p.level]];
  if (p.recentInjury) growth -= 0.02;
  const months = Number(p.monthsOff) || 0;
  const returning = past > Math.max(now * 1.5, now + 10);
  const keep = months <= 1 ? 0.6 : months <= 3 ? 0.4 : months <= 6 ? 0.3 : 0.25; // fração do volume habitual para recomeçar
  const startVolume = Math.min(45, Math.max(8, now || (past ? 0 : DEFAULT_VOLUME[p.level]), returning ? past * keep : 0));
  const longestEver = Number(p.longestEverKm) || 0;
  const longStart = Math.max(Number(p.longestKm) || 0, startVolume * 0.35, returning ? Math.min(longestEver, maxLong) * 0.45 : 0, 4);
  return {
    vdot, baseVdot, detrain, trail, raceKm, dplus, effortKm, ref, predicted, goalMin, paces, peak, maxLong, taper, minWeeks, growth, dplusPerKm: raceKm ? dplus / raceKm : 0,
    returning, returnGrowth: months > 6 ? 0.12 : 0.15, returnTarget: past * 0.8, minStep: returning ? 3 : 1.5,
    longStart, longStep: returning || experienced ? 2.5 : 1.5, startVolume,
  };
}

export function suggestLevel(p: Pick<AthleteProfile, 'weeklyKm' | 'years' | 'pastWeeklyKm'>): Level {
  const k = Math.max(Number(p.weeklyKm) || 0, Number(p.pastWeeklyKm) || 0), y = Number(p.years) || 0;
  return k >= 40 || (y >= 3 && k >= 30) ? 'adv' : k >= 15 || y >= 1 ? 'int' : 'ini';
}

export function planWarnings(p: AthleteProfile, m: AthleteModel, start: ISODate): string[] {
  const w: string[] = [];
  const weeks = diffDays(mondayOf(start), mondayOf(p.raceDate)) / 7 + 1;
  const goal = p.goal ?? 'race';
  if (goal === 'maintain') return m.returning ? [`Retomada: como você já tem base, o plano recomeça em ~${Math.round(m.startVolume)} km/semana e sobe aos poucos até o volume que você quer manter.`] : [];
  if (goal === 'race' && weeks < m.minWeeks) w.push(`Faltam só ${weeks} semanas — para esse objetivo o ideal seriam ${m.minWeeks}+. O plano será comprimido; priorize completar bem a prova.`);
  if (m.goalMin && !m.trail) {
    const pred = predictTime(m.vdot, m.raceKm), gap = 1 - m.goalMin / pred;
    if (gap > 0.07) w.push(`Sua meta é ${Math.round(gap * 100)}% mais rápida que a previsão pelo seu histórico (${fmtTime(pred)}). O plano usa a meta como ritmo de prova, mas os treinos-base usam seu nível atual.`);
  }
  if (m.detrain < 1) w.push(`Ritmos descontados pela pausa de ${Number(p.monthsOff)} ${Number(p.monthsOff) === 1 ? 'mês' : 'meses'} (cerca de ${Math.round((1 - m.detrain) * 100)}% mais leves). O teste de avaliação recalibra quando você fizer.`);
  if (m.returning) w.push(`Retomada: como você já tem base, o plano recomeça em ~${Math.round(m.startVolume)} km/semana e sobe mais rápido nas primeiras semanas, até perto do seu volume habitual. Se sentir dor ou cansaço fora do normal, segure a progressão.`);
  if (m.trail && p.trailDays && !p.trailDays.includes(p.longDay)) w.push('Seu longão cai num dia sem acesso à trilha. Dá para fazer na esteira ou na rua, mas, se puder, faça o longão no dia em que vai à trilha: é o treino que mais se beneficia do terreno.');
  if (m.trail && p.trailDays && p.trailDays.length === 0 && !p.treadmill) w.push('Sem trilha nem esteira, as subidas virão de ladeiras e escadarias. Funciona, mas tente ao menos um treino por mês em trilha antes da prova.');
  if (goal === 'race' && p.level === 'ini' && m.ref >= 42.2 && (Number(p.weeklyKm) || 0) < 20) w.push('Maratona ou ultra como primeira prova longa é um salto grande. Considere uma meia antes.');
  return w;
}

export interface Slot { d: number; role: 'long' | 'q' | 'e' }

/** Escolhe os dias de treino entre os disponíveis, espaçando ao máximo, e define o papel de cada um. */
export function weekLayout(p: AthleteProfile): Slot[] {
  const avail = [...new Set(p.availDays.map(Number))].sort((a, b) => a - b);
  const longDay = avail.includes(p.longDay) ? p.longDay : avail[avail.length - 1];
  const others = avail.filter(d => d !== longDay);
  const k = Math.min(p.daysPerWeek - 1, others.length);
  const combos: number[][] = [];
  const rec = (s: number, cur: number[]) => {
    if (cur.length === k) { combos.push([...cur]); return; }
    for (let i = s; i < others.length; i++) { cur.push(others[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  let best: number[] = [], bestScore = -Infinity;
  for (const c of combos) {
    const days = [...c, longDay].sort((a, b) => a - b);
    let minGap = 7, sq = 0;
    for (let i = 0; i < days.length; i++) {
      const gap = ((days[(i + 1) % days.length] - days[i] + 7) % 7) || 7;
      minGap = Math.min(minGap, gap); sq += gap * gap;
    }
    const score = minGap * 100 - sq;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  const off = (d: number) => (d - longDay + 7) % 7;
  const o = [...best].sort((a, b) => off(a) - off(b));
  const n = o.length + 1;
  const qCount = p.level === 'ini' || n < 5 ? 1 : 2;
  let qd: number[] = [];
  if (o.length && qCount === 1) qd = [o.reduce((b, d) => (Math.abs(off(d) - 3.5) < Math.abs(off(b) - 3.5) ? d : b), o[0])];
  if (qCount === 2) {
    let bs = -1;
    for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) {
      const a = off(o[i]), b = off(o[j]), s = Math.min(a, b - a, 7 - b);
      if (s > bs) { bs = s; qd = [o[i], o[j]]; }
    }
  }
  const slots: Slot[] = [{ d: longDay, role: 'long' }, ...o.map(d => ({ d, role: (qd.includes(d) ? 'q' : 'e') as Slot['role'] }))];
  return slots.sort((a, b) => a.d - b.d);
}

export function phaseOf(i: number, N: number, taper: number): 0 | 1 | 2 | 3 {
  if (i >= N - taper) return 3;
  const B = N - taper;
  if (B < 4) return 2;
  const pos = i / B;
  return pos < 0.35 ? 0 : pos < 0.7 ? 1 : 2;
}
