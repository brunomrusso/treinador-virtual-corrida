import type { AthleteProfile, TestKind } from './types.ts';
import type { AthleteModel } from './model.ts';
import { half } from './model.ts';
import { fmtPace, fmtTime } from './pace.ts';
import { trailVariants, type TrailKind } from './terrain.ts';

export interface Workout { title: string; km: number; steps: string[]; dplus?: number; kind?: TrailKind; wu?: number; cd?: number; runWalk?: boolean; test?: TestKind }
type Item = [title: string, mainKm: number, main: string, kind?: TrailKind];

const easyRange = (m: AthleteModel) => `${fmtPace(m.paces.E[0])}–${fmtPace(m.paces.E[1])}`;

/** Treino de qualidade conforme fase, distância, modalidade e nível. */
export function qualityWorkout(p: AthleteProfile, m: AthleteModel, phase: number, rotation: number, budget: number, soft: boolean): Workout {
  const pc = m.paces, T = fmtPace(pc.T), I = fmtPace(pc.I), R = fmtPace(pc.R), P = fmtPace(pc.P), M = fmtPace(pc.M);
  let list: Item[];
  if (m.trail) {
    const t = (title: string, km: number, kind: TrailKind): Item => [title, km, '', kind];
    list = ([
      [soft ? t('Subidas curtas', 1.5, 'hills_short_soft') : t('Subidas curtas', 2.5, 'hills_short')],
      [t('Subida contínua', 4, 'hills_cont'), t('Fartlek em trilha', 4, 'fartlek')],
      [t('Subidas longas + descida técnica', 5, 'hills_down'), t('Power hiking', 4, 'hike'), t('Limiar no plano', 5, 'flat_threshold')],
      [t('Ativação em subida', 2, 'activation')],
    ] as Item[][])[phase];
  } else if (soft) {
    list = ([
      [['Acelerações', 1, "6 × 20s acelerações progressivas, rec 1' caminhando"], ['Fartlek leve', 2.5, "6 × 1' moderado / 2' leve"]],
      [['Fartlek', 3, "8 × 1' forte / 1'30 leve"], ['Subidas curtas', 2, '6 × 30s subida firme, volta caminhando']],
      [['Ritmo de prova', 3, `3 × 5' em ${P}/km, rec 2' caminhando`], ['Progressivo', 4, `20' começando leve e terminando em ${P}/km`]],
      [['Ativação', 1.5, `4 × 1' em ${P}/km, rec 1'30`]],
    ] as Item[][])[phase];
  } else {
    const specific: Record<number, Item[]> = {
      5: [['Intervalado 800 m', 6, `6 × 800 m em ${I}/km, rec 2' trote`], ['Intervalado 1000 m', 6, `5 × 1000 m em ${I}/km, rec 2'30`], ['Tiros de 400 m', 6, `12 × 400 m em ${R}/km, rec 1'30`]],
      10: [['Intervalado 1 km', 6, `5 × 1 km em ${I}/km, rec 2'`], ['Ritmo de prova', 7, `3 × 2 km em ${P}/km, rec 2'`], ['Limiar 1600 m', 7, `4 × 1600 m em ${T}/km, rec 1'30`]],
      21.1: [['Ritmo de meia', 10, `3 × 3 km em ${P}/km, rec 3'`], ['Blocos longos', 11, `2 × 5 km em ${P}/km, rec 3'`], ['Limiar 1 km', 7, `6 × 1 km em ${T}/km, rec 1'`]],
      42.2: [['Blocos de maratona', 13, `2 × 6 km em ${M}/km, rec 2'`], ['Limiar 3 km', 10, `3 × 3 km em ${T}/km, rec 2'`], ['Contínuo em M', 11, `10 km em ${M}/km`]],
    };
    list = ([
      [['Fartlek', 4, `8 × 1' forte (~${T}/km) / 1' leve`], ['Subidas', 3, '8 × 45s subida forte, volta trotando'], ['Leve + acelerações', 1.5, '6 × 20s acelerações ao fim da rodagem']],
      [['Tempo run', 6, `3 × 8' em ${T}/km, rec 2' trote`], ['Limiar contínuo', 5, `20' contínuos em ${T}/km`], ['Progressivo', 6, `30' progressivo: terço final em ${M}→${T}/km`]],
      specific[m.ref],
      [['Ativação', 2, `4 × 1' em ${P}/km, rec 1'30`], ['Afiação', 3, `3 × 1 km em ${P}/km, rec 2'`]],
    ] as Item[][])[phase];
  }
  const [title, mainKm, main, kind] = list[rotation % list.length];
  const small = budget < 5;
  const wu = small ? 1 : p.level === 'ini' ? 1.5 : 2, cd = small ? 1 : 1.5;
  const km = half(Math.max(wu + mainKm + cd, Math.min(budget, wu + mainKm + cd + 3)));
  if (kind) return { ...trailVariants(p, m, { kind, title, km, dplus: 0, phase, wu, cd }).trail, kind, wu, cd };
  return { title, km, steps: [`Aquecimento: ${wu} km leve (${easyRange(m)}/km) + mobilidade`, main, `Desaquecimento: ${cd} km bem leve`, `Total ≈ ${km} km`] };
}

export function easyRun(p: AthleteProfile, m: AthleteModel, km: number, weekVolume: number, dplus: number): Workout {
  if (p.level === 'ini' && weekVolume < 13) {
    const run = weekVolume < 10 ? 2 : 4, mins = Math.round(km * m.paces.E[1]);
    const reps = Math.max(4, Math.round(mins / (run + 1)));
    return { title: 'Corrida/caminhada', km, runWalk: true, kind: m.trail ? 'easy' : undefined, steps: [`${reps} × (${run}' trote leve + 1' caminhada)`, 'Ritmo de conversa: você deve conseguir falar frases inteiras', `≈ ${km} km / ${mins} min`] };
  }
  if (m.trail) return { ...trailVariants(p, m, { kind: 'easy', title: 'Rodagem em trilha', km, dplus, phase: 0 }).trail, kind: 'easy' };
  return { title: 'Rodagem leve', km, dplus, steps: [`${km} km em ${easyRange(m)}/km`, 'Ritmo de conversa (zona 2)', 'Opcional: 4 × 20s acelerações no final'] };
}

export function longRun(p: AthleteProfile, m: AthleteModel, km: number, phase: number, dplus: number): Workout {
  if (m.trail) return { ...trailVariants(p, m, { kind: 'long', title: 'Longão em trilha', km, dplus, phase }).trail, kind: 'long' };
  const steps = [`${km} km em ${easyRange(m)}/km`];
  if (phase === 2 && p.level !== 'ini' && m.ref >= 21.1) {
    const fin = half(Math.min(km * 0.35, m.ref >= 42.2 ? 12 : 6));
    steps.push(`Últimos ${fin} km em ritmo de prova (${fmtPace(m.paces.P)}/km)`);
  }
  steps.push(km >= 16 ? 'Leve gel e água: treine a estratégia da prova' : 'Mantenha conversa possível a maior parte do tempo');
  return { title: 'Longão', km, steps };
}

export function raceDay(p: AthleteProfile, m: AthleteModel): Workout {
  const goal = m.goalMin ? `meta ${fmtTime(m.goalMin)}` : `previsão ${fmtTime(m.predicted)}`;
  return { title: p.raceName || 'Dia de prova', km: m.raceKm, dplus: m.dplus, steps: [
    `${m.raceKm} km${m.dplus ? ` · ${m.dplus} m D+` : ''} — ${goal}`,
    m.trail ? 'Largue contido: as primeiras subidas definem a prova. Coma desde a 1ª hora.' : `Ritmo-alvo: ${fmtPace(m.paces.P)}/km. Primeiro km um pouco mais lento.`,
    'Nada de novo no dia: tênis, roupa e gel já testados.'] };
}

/**
 * "Começar a correr": corrida/caminhada em que os minutos correndo sobem ao longo do ciclo
 * (1 → 30 min contínuos). O dia mais longo da semana tem 10 min a mais.
 */
export function startSession(m: AthleteModel, i: number, N: number, longer: boolean): Workout {
  const RUN = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30];
  const t = N > 2 ? Math.min(1, Math.max(0, i / (N - 2))) : 1;
  const run = RUN[Math.round(t * (RUN.length - 1))];
  const fmtM = (x: number) => String(x).replace('.', ',');
  const walkPace = 12; // min/km caminhando rápido
  if (run >= 20) {
    const main = Math.min(run + (longer ? 5 : 0), 35);
    const km = half(Math.max(1.5, main / m.paces.E[1] + 10 / walkPace));
    return { title: 'Corrida contínua', km, runWalk: true, steps: ["5' caminhada rápida", `${main}' correndo leve, sem parar`, "5' caminhada para soltar", 'Ritmo de conversa: se não der para falar, diminua'] };
  }
  const walk = run < 3 ? 2 : run < 10 ? 1.5 : 1;
  const total = longer ? 40 : 30;
  const reps = Math.max(3, Math.floor((total - 10) / (run + walk)));
  const km = half(Math.max(1.5, (reps * run) / m.paces.E[1] + (reps * walk + 10) / walkPace));
  return { title: 'Corrida/caminhada', km, runWalk: true, steps: [
    "5' caminhada rápida para aquecer",
    `${reps} × (${fmtM(run)}' correndo leve + ${fmtM(walk)}' caminhando)`,
    "5' caminhada para soltar",
    'Correndo bem devagar: o objetivo é completar, não ir rápido'] };
}

/** Fim do ciclo sem prova: tomada de tempo (evoluir) ou desafio de correr a distância inteira (começar a correr). */
export function timeTrial(p: AthleteProfile, m: AthleteModel): Workout {
  const km = m.raceKm;
  if (p.goal === 'start') return { title: `Desafio final: ${km} km correndo`, km, test: 'race', steps: [
    'Aquecimento: 5 min caminhando rápido',
    `${km} km correndo sem parar, num ritmo em que dá para falar frases curtas. Se precisar, caminhe 1 min e volte`,
    'Anote o tempo: é a sua primeira marca, e ela calibra o próximo plano'] };
  const goal = m.goalMin ? `meta ${fmtTime(m.goalMin)}` : `previsão ${fmtTime(m.predicted)}`;
  return { title: `Tomada de tempo: ${String(km).replace('.', ',')} km`, km, test: 'race', steps: [
    `Aquecimento: 2 km leve + 4 × 20s acelerações`,
    `${km} km no seu melhor, em percurso plano — ${goal}`,
    `Ritmo-alvo: ${fmtPace(m.paces.P)}/km. Largue controlado e acelere no fim`,
    'Anote o tempo exato: ele mostra quanto você evoluiu e recalibra os ritmos'] };
}

/** Teste de avaliação: recalibra ritmos (e a FC de limiar, no de 30 min). Sempre em terreno plano. */
export function testWorkout(p: AthleteProfile, m: AthleteModel, kind: TestKind): Workout {
  const wu = 2, cd = 1.5;
  const flat = 'em terreno plano (pista, rua plana ou esteira a 1%)';
  if (kind === '30min') {
    const km = half(wu + 30 / m.paces.T + cd);
    return { title: 'Teste de 30 minutos', km, test: kind, steps: [
      `Aquecimento: ${wu} km leve + 4 × 20s acelerações`,
      `30' no máximo sustentável — forte, mas constante do início ao fim — ${flat}`,
      `Desaquecimento: ${cd} km bem leve`,
      'Anote a distância dos 30 min e a FC média dos últimos 20 min: recalibra ritmo e FC'] };
  }
  const dist = kind === '5k' ? 5 : 3;
  return { title: `Teste de ${dist} km`, km: half(wu + dist + cd), test: kind, steps: [
    `Aquecimento: ${wu} km leve + 4 × 20s acelerações`,
    `${dist} km no máximo que você sustenta, ${flat}. Largue controlado e acelere no último km`,
    `Desaquecimento: ${cd} km bem leve`,
    'Anote o tempo exato: ele recalibra seus ritmos'] };
}
