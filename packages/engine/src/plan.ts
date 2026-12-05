import type { AthleteProfile, Feeling, Injury, ISODate, PlanState, Race, Session, Severity, Terrain, TestKind, Week, ZoneSettings } from './types.ts';
import { addDays, diffDays, fmtShort, mondayOf, weekEnd } from './dates.ts';
import { athleteModel, half, planWarnings } from './model.ts';
import { generateWeeks } from './generate.ts';
import { hrCheck } from './zones.ts';
import { paceAt, vdotFrom, fmtTime } from './pace.ts';

export const weekPlannedKm = (w: Week) => w.sessions.reduce((a, s) => a + (s.type === 'race' ? 0 : s.km), 0);
export const weekDoneKm = (w: Week) => w.sessions.reduce((a, s) => a + (s.status === 'done' && s.type !== 'race' ? (Number(s.realKm) || s.km) : 0), 0);
export const currentWeek = (st: PlanState, today: ISODate) => st.weeks.find(w => w.start <= today && weekEnd(w.start) >= today);

/** Cria o plano inicial do atleta. */
export function createPlan(profile: AthleteProfile, today: ISODate): PlanState {
  const startVolume = athleteModel(profile).startVolume;
  const { weeks, model } = generateWeeks(profile, { planStart: today, from: today, startVolume, revision: 0 });
  const warnings = planWarnings(profile, model, today);
  const longMax = Math.max(0, ...weeks.flatMap(w => w.sessions).filter(s => s.type === 'long').map(s => s.km));
  if ((model.trail || model.raceKm >= 21) && longMax < model.raceKm * 0.55)
    warnings.push(`Com seu volume atual e o tempo até a prova, o maior longão previsto é ${longMax} km. Dá para completar, mas com pouca margem: se puder, escolha uma prova mais adiante.`);
  // plano novo já nasce com a pausa descontada nos ritmos (não precisa do ajuste de planos antigos)
  const prof = model.detrain < 1 ? { ...profile, detrainNoted: true } : profile;
  return { profile: prof, planStart: today, revision: 0, weeks, log: [{ date: today, kind: 'created', text: 'Plano criado.' }], evaluated: [], injury: null, warnings };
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
  const { weeks } = generateWeeks(st.profile, { planStart: st.planStart, from: today, startVolume: vol, injury: st.injury, revision, races: st.races });
  const merged: Week[] = st.weeks.filter(w => weekEnd(w.start) < today);
  for (const nw of weeks) {
    const old = st.weeks.find(w => w.start === nw.start);
    if (old && nw.start <= today) {
      const kept = old.sessions.filter(s => s.date < today || s.status !== 'pending');
      const fresh = nw.sessions.filter(s => !kept.some(k => k.date === s.date));
      // Treinos que o atleta mudou de dia continuam no dia escolhido (com o conteúdo recalculado).
      // Se o dia original já passou (o gerador não recria), o treino antigo é mantido como estava.
      const used = new Set<Session>();
      for (const o of old.sessions.filter(s => s.moved && s.status === 'pending' && s.date >= today)) {
        // o par dele é um treino novo do mesmo tipo cujo dia não tem um treino antigo (não mudado) do mesmo tipo
        const match = fresh.find(f => !used.has(f) && f.type === o.type
          && !old.sessions.some(x => !x.moved && x.status === 'pending' && x.date === f.date && x.type === f.type));
        if (match) { used.add(match); match.date = o.date; match.moved = true; }
        else { const c = { ...o }; used.add(c); fresh.push(c); }
      }
      // Dois treinos no mesmo dia: fica o que foi mudado pelo atleta
      const byDate = new Map<ISODate, Session>();
      for (const f of fresh) { const cur = byDate.get(f.date); if (!cur || (f.moved && !cur.moved)) byDate.set(f.date, f); }
      nw.sessions = [...kept, ...[...byDate.values()].filter(f => !kept.some(k => k.date === f.date))].sort((a, b) => (a.date < b.date ? -1 : 1));
    }
    merged.push(nw);
  }
  // O mesmo aviso no mesmo dia aparece uma vez só (ex.: salvar o perfil duas vezes)
  const log = reason ? [{ date: today, ...reason }, ...st.log.filter(l => !(l.date === today && l.text === reason.text))] : st.log;
  const next: PlanState = { ...st, revision, weeks: merged, log };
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
  // Feedback: treinos que pesaram demais seguram a progressão; fazer a mais não acelera o plano
  const doneS = w.sessions.filter(x => x.status === 'done' && x.type !== 'race');
  const heavy = doneS.filter(x => x.feeling === 'hard' || (x.rpe ?? 0) >= 9 || (x.type === 'easy' && (x.rpe ?? 0) >= 7)).length;
  const light = doneS.filter(x => x.feeling === 'easy').length;
  if (heavy >= 2 && w.target > 0) {
    s = regenerate(s, today, { kind: 'adapted', text: `Semana de ${fmtShort(w.start)}: ${heavy} treinos pesaram mais do que deviam. A próxima semana repete o volume desta (${Math.round(w.target)} km) em vez de subir. Durma bem e mantenha as rodagens realmente leves.` }, Math.max(8, w.target));
    return { state: s, adapted: true };
  }
  const hot = doneS.filter(x => hrCheck(s.profile, x)).length;
  if (hot >= 2) s.log = [{ date: today, kind: 'info', text: `Semana de ${fmtShort(w.start)}: em ${hot} treinos leves sua FC média passou da Z2. Leve é leve: diminua o ritmo, mesmo que pareça devagar demais. É isso que constrói a base sem acumular cansaço.` }, ...s.log];
  if (pct > 1.2) s.log = [{ date: today, kind: 'info', text: `Semana de ${fmtShort(w.start)}: você correu ${Math.round((pct - 1) * 100)}% a mais que o planejado. O plano não acelera por isso: subir volume rápido demais é a principal causa de lesão. Prefira cumprir o previsto.` }, ...s.log];
  else if (light >= 2 && heavy === 0) s.log = [{ date: today, kind: 'info', text: 'Os treinos estão parecendo fáceis. Se continuar assim, faça um teste (5 ou 10 km forte) e atualize o tempo no cadastro para recalibrar seus ritmos.' }, ...s.log];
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
  if (other && other.status !== 'pending') return { state: st, warning: null, error: 'Não dá para trocar com um treino já registrado.' };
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

export interface DoneDetails { realKm?: number | null; rpe?: number | null; realMin?: number | null; realDplus?: number | null; realAvgHr?: number | null; feeling?: Feeling | null; note?: string | null; source?: 'manual' | 'strava'; activityIds?: number[] | null; realTerrain?: Terrain | null; terrainGuess?: Terrain | null }

/** Marca o status de um treino. Ao marcar como feito, guarda o que foi realizado; ao desfazer, limpa. */
export function setSessionStatus(st: PlanState, id: string, status: 'pending' | 'done' | 'skipped', extra: DoneDetails = {}): PlanState {
  return { ...st, weeks: st.weeks.map(w => ({ ...w, sessions: w.sessions.map(s => {
    if (s.id !== id) return s;
    if (status !== 'done') return { ...s, status, realKm: null, rpe: null, realMin: null, realDplus: null, realAvgHr: null, feeling: null, note: null, source: null, activityIds: null, realTerrain: null, terrainGuess: null };
    return { ...s, status, realKm: extra.realKm ?? s.km, rpe: extra.rpe ?? null, realMin: extra.realMin ?? null, realDplus: extra.realDplus ?? null, realAvgHr: extra.realAvgHr ?? s.realAvgHr ?? null,
      feeling: extra.feeling ?? null, note: extra.note ?? null, source: extra.source ?? 'manual', activityIds: extra.activityIds ?? null,
      realTerrain: extra.realTerrain ?? s.terrain ?? null, terrainGuess: extra.terrainGuess ?? null };
  }) })) };
}

/** Onde um treino já feito foi realizado de verdade (confirma ou corrige o palpite). Não mexe no plano. */
export function setRealTerrain(st: PlanState, id: string, terrain: Terrain): PlanState {
  return { ...st, weeks: st.weeks.map(w => ({ ...w, sessions: w.sessions.map(s => (s.id === id ? { ...s, realTerrain: terrain, terrainGuess: null } : s)) })) };
}

/** Diferença entre o feito e o planejado, em km (positivo = fez a mais). */
export function kmDelta(s: Session): number | null {
  if (s.status !== 'done' || s.realKm == null) return null;
  return Math.round((Number(s.realKm) - s.km) * 10) / 10;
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
export function updateProfile(st: PlanState, today: ISODate, profile: AthleteProfile, message?: string): PlanState {
  const s = regenerate({ ...st, profile }, today, { kind: 'adapted', text: message ?? 'Você mudou rotina ou prova: o restante do plano foi recalculado.' });
  return { ...s, warnings: planWarnings(profile, athleteModel(profile), st.planStart) };
}

/** Semana liberada para o atleta? (semanal: no início da semana; mensal: blocos de 4 semanas) */
/**
 * Semana liberada? Na data de liberação (segunda) ou um dia antes, no domingo, se a semana anterior
 * já foi fechada e avaliada (ver canCloseWeekEarly).
 */
export function isReleased(st: PlanState, w: Week, today: ISODate): boolean {
  const rd = releaseDate(st, w);
  return rd <= today || (rd === addDays(today, 1) && st.evaluated.includes(addDays(rd, -7)));
}

/** Hora (local) do domingo a partir da qual a semana pode ser fechada antes da meia-noite. */
export const EARLY_CLOSE_HOUR = 19;

/**
 * Domingo à noite (a partir das 19h), a semana atual pode ser fechada antes da hora se nenhum treino
 * do dia ainda estiver pendente — o longão de domingo feito depois das 19h fecha a semana quando for registrado.
 * Fechar = avaliar a semana (autoAdapt) e liberar a próxima.
 */
export function canCloseWeekEarly(st: PlanState, today: ISODate, hour: number): boolean {
  if (hour < EARLY_CLOSE_HOUR) return false;
  const w = currentWeek(st, today);
  if (!w || weekEnd(w.start) !== today || st.evaluated.includes(w.start)) return false;
  return !w.sessions.some(s => s.date === today && s.status === 'pending');
}

/** Fecha a semana antes da hora quando dá (ver canCloseWeekEarly); senão, a avaliação normal de semanas terminadas. */
export function closeWeeks(st: PlanState, today: ISODate, hour: number): { state: PlanState; adapted: boolean } {
  return autoAdapt(st, canCloseWeekEarly(st, today, hour) ? addDays(today, 1) : today);
}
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

export interface TestInput { km: number; minutes: number; avgHr?: number | null }
export interface TestPreview { beforeVdot: number; afterVdot: number; beforeT: number; afterT: number; changePct: number; worse: boolean }

/** Compara o resultado do teste com o nível atual: limiar antes × depois. Não muda nada. */
export function previewTest(p: AthleteProfile, input: TestInput): TestPreview {
  const before = athleteModel(p);
  const afterVdot = Math.max(22, Math.min(80, vdotFrom(input.km, input.minutes)));
  const changePct = (afterVdot / before.vdot - 1) * 100;
  return { beforeVdot: before.vdot, afterVdot, beforeT: before.paces.T, afterT: paceAt(afterVdot, 0.88), changePct, worse: changePct < -2 };
}

/**
 * Registra o teste no histórico. Com `apply`, atualiza o nível do atleta (prova de referência e, no teste
 * de 30 min com FC, a FC de limiar) e recalcula os treinos daqui para frente.
 */
export function recordTest(st: PlanState, kind: TestKind, input: TestInput, today: ISODate, apply: boolean, sessionId?: string): PlanState {
  const pv = previewTest(st.profile, input);
  const tests = [...(st.tests ?? []), { date: today, ...(sessionId ? { sessionId } : {}), kind, km: input.km, minutes: input.minutes, avgHr: input.avgHr ?? null, vdot: Math.round(pv.afterVdot * 10) / 10, applied: apply }];
  if (!apply) return { ...st, tests };
  const z: ZoneSettings | undefined = st.profile.zones;
  const zones: ZoneSettings | undefined = kind === '30min' && input.avgHr && z?.hrSource !== 'lab'
    ? { ...(z ?? { guide: st.profile.mode === 'trail' ? 'rpe' : 'pace' }), hrSource: 'field', lthr: input.avgHr }
    : z;
  const profile: AthleteProfile = { ...st.profile, recentDist: Math.round(input.km * 100) / 100, recentTime: fmtTime(input.minutes), zones,
    fitnessSource: kind === 'race' ? 'race' : 'test', fitnessDate: today };
  const label = kind === '30min' ? 'Teste de 30 min' : kind === 'race' ? `Prova de ${input.km} km` : `Teste de ${kind === '5k' ? 5 : 3} km`;
  const fmt = (v: number) => { const mm = Math.floor(v), ss = Math.round((v - mm) * 60); return `${mm}:${String(ss).padStart(2, '0')}`; };
  return regenerate({ ...st, profile, tests }, today, { kind: 'adapted', text: `${label}: seu ritmo de limiar foi de ${fmt(pv.beforeT)} para ${fmt(pv.afterT)}/km${zones?.lthr && kind === '30min' && input.avgHr ? ` e sua FC de limiar ficou em ${input.avgHr} bpm` : ''}. Ritmos e zonas atualizados nos próximos treinos.` });
}

/** Adiciona, altera ou remove uma prova B/C e recalcula o plano daqui para frente. */
export function saveRace(st: PlanState, today: ISODate, race: Race): PlanState {
  const exists = (st.races ?? []).some(r => r.id === race.id);
  const races = exists ? (st.races ?? []).map(r => (r.id === race.id ? race : r)) : [...(st.races ?? []), race];
  return regenerate({ ...st, races }, today, { kind: 'adapted', text: `${exists ? 'Prova atualizada' : 'Prova adicionada'}: ${race.name || 'prova'} em ${fmtShort(race.date)} (${race.priority === 'B' ? 'B, com mini-polimento' : 'C, como treino'}). O plano ao redor foi ajustado.` });
}
export function removeRace(st: PlanState, today: ISODate, raceId: string): PlanState {
  const race = (st.races ?? []).find(r => r.id === raceId);
  if (!race) return st;
  const races = (st.races ?? []).filter(r => r.id !== raceId);
  // a sessão da prova (se ainda pendente) sai na regeneração; se já foi feita, fica no histórico
  return regenerate({ ...st, races }, today, { kind: 'info', text: `Prova removida: ${race.name || 'prova'} em ${fmtShort(race.date)}. Os treinos daquela semana voltaram ao normal.` });
}
