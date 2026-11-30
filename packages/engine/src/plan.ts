import type { AthleteProfile, Injury, ISODate, PlanState, Severity, Terrain, Week } from './types.ts';
import { addDays, diffDays, fmtShort, mondayOf, weekEnd } from './dates.ts';
import { athleteModel, DEFAULT_VOLUME, half, planWarnings } from './model.ts';
import { generateWeeks } from './generate.ts';

export const weekPlannedKm = (w: Week) => w.sessions.reduce((a, s) => a + (s.type === 'race' ? 0 : s.km), 0);
export const weekDoneKm = (w: Week) => w.sessions.reduce((a, s) => a + (s.status === 'done' && s.type !== 'race' ? (Number(s.realKm) || s.km) : 0), 0);
export const currentWeek = (st: PlanState, today: ISODate) => st.weeks.find(w => w.start <= today && weekEnd(w.start) >= today);

/** Cria o plano inicial do atleta. */
export function createPlan(profile: AthleteProfile, today: ISODate): PlanState {
  const startVolume = Math.max(8, Number(profile.weeklyKm) || DEFAULT_VOLUME[profile.level]);
  const { weeks, model } = generateWeeks(profile, { planStart: today, from: today, startVolume, revision: 0 });
  const warnings = planWarnings(profile, model, today);
  const longMax = Math.max(0, ...weeks.flatMap(w => w.sessions).filter(s => s.type === 'long').map(s => s.km));
  if ((model.trail || model.raceKm >= 21) && longMax < model.raceKm * 0.55)
    warnings.push(`Com seu volume atual e o tempo até a prova, o maior longão previsto é ${longMax} km. Dá para completar, mas com pouca margem: se puder, escolha uma prova mais adiante.`);
  return { profile, planStart: today, revision: 0, weeks, log: [{ date: today, kind: 'created', text: 'Plano criado.' }], evaluated: [], injury: null, warnings };
}

/**
 * Recalcula o plano de `today` em diante. Mantém o passado e treinos já registrados.
 * `startVolume` opcional força o volume de recomeço.
 */
export function regenerate(st: PlanState, today: ISODate, reason?: { kind: 'adapted' | 'injury' | 'info'; text: string }, startVolume?: number): PlanState {
  const cur = currentWeek(st, today) ?? st.weeks.find(w => w.start > today);
  let vol = cur ? Math.max(cur.target, 8) : 8;
  const past = st.weeks.filter(w => weekEnd(w.start) < today).slice(-2);
  const logged = past.filter(w => w.sessions.some(s => s.status !== 'pending'));
  if (logged.length) {
    const act = logged.reduce((a, w) => a + weekDoneKm(w), 0) / logged.length;
    const plan = logged.reduce((a, w) => a + w.target, 0) / logged.length;
    if (act < plan * 0.85) vol = Math.max(8, Math.min(vol, act * 1.15));
  }
  if (startVolume) vol = startVolume;
  const revision = st.revision + 1;
  const { weeks } = generateWeeks(st.profile, { planStart: st.planStart, from: today, startVolume: vol, injury: st.injury, revision });
  const merged: Week[] = st.weeks.filter(w => weekEnd(w.start) < today);
  for (const nw of weeks) {
    const old = st.weeks.find(w => w.start === nw.start);
    if (old && nw.start <= today) {
      const kept = old.sessions.filter(s => s.date < today || s.status !== 'pending');
      nw.sessions = [...kept, ...nw.sessions.filter(s => !kept.some(k => k.date === s.date))].sort((a, b) => (a.date < b.date ? -1 : 1));
    }
    merged.push(nw);
  }
  const next: PlanState = { ...st, revision, weeks: merged, log: reason ? [{ date: today, ...reason }, ...st.log] : st.log };
  return next;
}

/**
 * Avalia semanas encerradas. Se a aderência da última foi < 60%, recalibra o plano.
 * Retorna o novo estado e se houve readaptação.
 */
export function autoAdapt(st: PlanState, today: ISODate): { state: PlanState; adapted: boolean } {
  const ended = st.weeks.filter(w => weekEnd(w.start) < today && !st.evaluated.includes(w.start));
  if (!ended.length) return { state: st, adapted: false };
  let s: PlanState = { ...st, evaluated: [...st.evaluated, ...ended.map(w => w.start)] };
  const w = ended[ended.length - 1];
  const plan = weekPlannedKm(w);
  if (!plan) return { state: s, adapted: false };
  if (!w.sessions.some(x => x.status !== 'pending')) {
    s.log = [{ date: today, kind: 'info', text: `Semana de ${fmtShort(w.start)} ficou sem registros. Marque os treinos feitos para o plano se ajustar ao que você realmente correu.` }, ...s.log];
    return { state: s, adapted: false };
  }
  const done = weekDoneKm(w), pct = done / plan;
  if (pct < 0.6) {
    const ns = Math.round(Math.max(8, done * 1.15, w.target * 0.6));
    s = regenerate(s, today, { kind: 'adapted', text: `Semana de ${fmtShort(w.start)}: você fez ${Math.round(pct * 100)}% do volume (${half(done)} de ${half(plan)} km). O plano foi recalibrado para recomeçar em ~${ns} km/semana e subir aos poucos, sem salto de carga.` }, ns);
    return { state: s, adapted: true };
  }
  if (w.sessions.some(x => x.type === 'long' && x.status !== 'done'))
    s.log = [{ date: today, kind: 'info', text: `O longão da semana de ${fmtShort(w.start)} não foi feito. Não compense dobrando: o próximo longão segue o plano.` }, ...s.log];
  return { state: s, adapted: false };
}

export type MoveResult = { state: PlanState; warning: string | null; error?: string };

/** Move um treino para outro dia da mesma semana; troca se o dia já tiver treino. */
export function moveSession(st: PlanState, id: string, toDate: ISODate): MoveResult {
  const weeks = structuredClone(st.weeks);
  const w = weeks.find(w => w.sessions.some(s => s.id === id));
  if (!w) return { state: st, warning: null, error: 'Treino não encontrado.' };
  if (toDate < w.start || toDate > weekEnd(w.start)) return { state: st, warning: null, error: 'Só é possível mudar para um dia da mesma semana.' };
  const s = w.sessions.find(x => x.id === id)!;
  if (s.type === 'race') return { state: st, warning: null, error: 'O dia da prova não pode ser mudado aqui.' };
  const other = w.sessions.find(x => x.date === toDate && x.id !== id);
  if (other?.type === 'race') return { state: st, warning: null, error: 'Não dá para trocar com o dia da prova.' };
  if (other) { other.date = s.date; other.moved = true; }
  s.date = toDate; s.moved = true;
  if (s.status === 'skipped') s.status = 'pending';
  w.sessions.sort((a, b) => (a.date < b.date ? -1 : 1));
  const hard = w.sessions.filter(x => x.hard).map(x => x.date);
  let warning: string | null = null;
  for (let i = 1; i < hard.length; i++) if (diffDays(hard[i - 1], hard[i]) === 1)
    warning = 'Atenção: dois treinos fortes em dias seguidos. Se possível, deixe um dia leve ou de descanso entre eles.';
  return { state: { ...st, weeks }, warning };
}

/** Marca o status de um treino. */
export function setSessionStatus(st: PlanState, id: string, status: 'pending' | 'done' | 'skipped', extra: { realKm?: number | null; rpe?: number | null } = {}): PlanState {
  return { ...st, weeks: st.weeks.map(w => ({ ...w, sessions: w.sessions.map(s => (s.id === id ? { ...s, status, realKm: status === 'done' ? extra.realKm ?? s.km : null, rpe: status === 'done' ? extra.rpe ?? null : null } : s)) })) };
}

/** Dias livres (sem treino) da semana do treino, a partir de hoje: sugestões para remarcar. */
export function freeDaysForMakeup(st: PlanState, id: string, today: ISODate): ISODate[] {
  const w = st.weeks.find(w => w.sessions.some(s => s.id === id));
  if (!w) return [];
  return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(w.start, i)).filter(d => d >= today && !w.sessions.some(s => s.date === d));
}

export function registerInjury(st: PlanState, today: ISODate, input: { severity: Severity; days: number; area?: string }): PlanState {
  const injury: Injury = { ...input, start: today, returnDate: addDays(today, Math.max(1, Math.round(input.days))) };
  let s = regenerate({ ...st, injury }, today, { kind: 'injury', text: `Lesão ${input.severity} registrada (${input.area || 'sem local informado'}): pausa até ${fmtShort(injury.returnDate)}, retorno com volume reduzido${input.severity !== 'leve' ? ' e sem treinos fortes nas primeiras semanas' : ''}.` });
  const weeksLeft = diffDays(injury.returnDate, st.profile.raceDate) / 7;
  if (weeksLeft < 3 && input.severity !== 'leve')
    s = { ...s, log: [{ date: today, kind: 'info', text: `Restarão ~${Math.max(0, Math.floor(weeksLeft))} semanas após o retorno. Considere trocar a meta para "completar" ou escolher outra prova.` }, ...s.log] };
  return s;
}

export function endInjury(st: PlanState, today: ISODate): PlanState {
  if (!st.injury) return st;
  return regenerate({ ...st, injury: { ...st.injury, returnDate: today } }, today, { kind: 'info', text: 'Retorno liberado: plano retomado com volume reduzido.' });
}

/** Atualiza rotina/prova e recalcula o futuro. */
export function updateProfile(st: PlanState, today: ISODate, profile: AthleteProfile): PlanState {
  const s = regenerate({ ...st, profile }, today, { kind: 'adapted', text: 'Você mudou rotina ou prova: o restante do plano foi recalculado.' });
  return { ...s, warnings: planWarnings(profile, athleteModel(profile), st.planStart) };
}

/** Semana liberada para o atleta? (semanal: no início da semana; mensal: blocos de 4 semanas) */
export function isReleased(st: PlanState, w: Week, today: ISODate): boolean { return releaseDate(st, w) <= today; }
export function releaseDate(st: PlanState, w: Week): ISODate {
  if (st.profile.release === 'monthly') return addDays(mondayOf(st.planStart), Math.floor(w.i / 4) * 28);
  return w.start;
}

/** Troca o terreno de um treino de trail (trilha, esteira ou rua) usando a versão pronta daquele treino. */
export function setSessionTerrain(st: PlanState, id: string, terrain: Terrain): PlanState {
  return { ...st, weeks: st.weeks.map(w => ({ ...w, sessions: w.sessions.map(s => {
    if (s.id !== id || !s.variants?.[terrain]) return s;
    return { ...s, ...s.variants[terrain]!, terrain };
  }) })) };
}
