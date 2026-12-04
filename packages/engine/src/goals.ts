import type { AthleteProfile, Goal, ISODate, PlanState } from './types.ts';
import { addDays, diffDays, mondayOf } from './dates.ts';
import { currentWeek, regenerate } from './plan.ts';

/** Objetivo do perfil (perfis antigos não têm o campo: prova-alvo). */
export const goalOf = (p: Pick<AthleteProfile, 'goal'>): Goal => p.goal ?? 'race';
/** Plano contínuo, sem data de fim (manutenção). */
export const isRolling = (p: Pick<AthleteProfile, 'goal'>) => goalOf(p) === 'maintain';
/** O ciclo termina numa tomada de tempo (evoluir / começar a correr), não numa prova. */
export const endsInTimeTrial = (p: Pick<AthleteProfile, 'goal'>) => goalOf(p) === 'improve' || goalOf(p) === 'start';

/** Horizonte do plano de manutenção (semanas geradas à frente); estende quando faltar pouco. */
export const ROLLING_WEEKS = 12;
const EXTEND_WHEN_LEFT = 6;
/** Semanas do ciclo "começar a correr". */
export const START_WEEKS = 10;

/** Domingo da última semana de um ciclo de `weeks` semanas começando na semana de `from`. */
export const cycleEnd = (from: ISODate, weeks: number): ISODate => addDays(mondayOf(from), weeks * 7 - 1);

const fmtKm = (km: number) => String(km).replace('.', ',');
/** Texto curto do objetivo, para cabeçalhos. */
export function goalLabel(p: AthleteProfile): string {
  const g = goalOf(p);
  const km = p.mode === 'trail' ? Number(p.trailKm) : Number(p.goalDist);
  if (g === 'maintain') return 'Manter o condicionamento';
  if (g === 'start') return 'Começar a correr';
  if (g === 'improve') return `Evoluir nos ${fmtKm(km)} km`;
  return p.raceName || (p.mode === 'trail' ? 'Prova de trail' : 'Prova-alvo');
}

/**
 * Manutenção: quando faltam menos de 6 semanas para o fim do horizonte, estende mais 12 a partir da próxima
 * segunda (a semana atual não muda). Para os outros objetivos não faz nada.
 */
export function extendRolling(st: PlanState, today: ISODate): PlanState {
  if (!isRolling(st.profile) || diffDays(today, st.profile.raceDate) >= EXTEND_WHEN_LEFT * 7) return st;
  const profile = { ...st.profile, raceDate: addDays(st.profile.raceDate, ROLLING_WEEKS * 7) };
  return regenerate({ ...st, profile }, addDays(mondayOf(today), 7));
}

/**
 * Cancela a prova-alvo no meio do ciclo e segue treinando em manutenção, sem perder o histórico.
 * Volume mantido: o da semana atual; perto da prova (fase específica ou polimento), 85% do maior volume já feito,
 * para não ficar preso no volume baixo do polimento nem continuar no pico.
 */
export function dropTargetRace(st: PlanState, today: ISODate): PlanState {
  const cur = currentWeek(st, today) ?? st.weeks.find(w => w.start > today);
  const peakDone = Math.max(8, ...st.weeks.filter(w => w.start <= today).map(w => w.target));
  const late = !!cur && cur.phase >= 2;
  const keep = Math.round(late ? peakDone * 0.85 : Math.max(8, cur?.target ?? peakDone));
  const profile: AthleteProfile = {
    ...st.profile, goal: 'maintain', maintainKm: keep, raceName: undefined, goalTime: undefined,
    raceDate: cycleEnd(today, ROLLING_WEEKS),
  };
  const text = `Prova-alvo cancelada. O plano segue em manutenção, por volta de ${keep} km/semana${late ? ', depois de uma semana mais leve' : ''}. Quando tiver uma nova prova, é só cadastrar na aba Provas.`;
  return regenerate({ ...st, profile, races: (st.races ?? []).filter(r => r.date > today) }, today, { kind: 'adapted', text }, late ? Math.round(keep * 0.75) : keep);
}
