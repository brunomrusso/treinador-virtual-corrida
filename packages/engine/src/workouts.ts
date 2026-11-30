import type { AthleteProfile } from './types.ts';
import type { AthleteModel } from './model.ts';
import { half } from './model.ts';
import { fmtPace, fmtTime } from './pace.ts';

export interface Workout { title: string; km: number; steps: string[]; dplus?: number }
type Item = [title: string, mainKm: number, main: string];

const easyRange = (m: AthleteModel) => `${fmtPace(m.paces.E[0])}–${fmtPace(m.paces.E[1])}`;

/** Treino de qualidade conforme fase, distância, modalidade e nível. */
export function qualityWorkout(p: AthleteProfile, m: AthleteModel, phase: number, rotation: number, budget: number, soft: boolean): Workout {
  const pc = m.paces, T = fmtPace(pc.T), I = fmtPace(pc.I), R = fmtPace(pc.R), P = fmtPace(pc.P), M = fmtPace(pc.M);
  let list: Item[];
  if (m.trail) {
    list = ([
      [soft ? ['Subidas curtas', 1.5, '6 × 30s subida firme (RPE 7), volta caminhando'] : ['Subidas curtas', 2.5, '10 × 45s subida forte (RPE 8), volta trotando']],
      [['Subida contínua', 4, "3 × 8' subindo em esforço de limiar (RPE 7), descida trotando controlada"], ['Fartlek em trilha', 4, "8 × 2' forte / 2' leve em terreno ondulado"]],
      [['Subidas longas + descida técnica', 5, "5 × 4' subida forte (RPE 8) + descida técnica em ritmo de prova"], ['Power hiking', 4, "6 × 3' subida caminhando forte (mãos nos joelhos ou bastão), volta trotando"], ['Limiar no plano', 5, `3 × 2 km em ${T}/km, rec 2'`]],
      [['Ativação em subida', 2, '6 × 30s subida forte, recupera descendo']],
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
  const [title, mainKm, main] = list[rotation % list.length];
  const small = budget < 5;
  const wu = small ? 1 : p.level === 'ini' ? 1.5 : 2, cd = small ? 1 : 1.5;
  const km = half(Math.max(wu + mainKm + cd, Math.min(budget, wu + mainKm + cd + 3)));
  return { title, km, steps: [`Aquecimento: ${wu} km leve (${easyRange(m)}/km) + mobilidade`, main, `Desaquecimento: ${cd} km bem leve`, `Total ≈ ${km} km`] };
}

export function easyRun(p: AthleteProfile, m: AthleteModel, km: number, weekVolume: number, dplus: number): Workout {
  if (p.level === 'ini' && weekVolume < 13) {
    const run = weekVolume < 10 ? 2 : 4, mins = Math.round(km * m.paces.E[1]);
    const reps = Math.max(4, Math.round(mins / (run + 1)));
    return { title: 'Corrida/caminhada', km, steps: [`${reps} × (${run}' trote leve + 1' caminhada)`, 'Ritmo de conversa: você deve conseguir falar frases inteiras', `≈ ${km} km / ${mins} min`] };
  }
  return {
    title: m.trail ? 'Rodagem em trilha' : 'Rodagem leve', km, dplus,
    steps: [`${km} km em ${m.trail ? 'esforço leve (RPE 3–4)' : easyRange(m) + '/km'}`,
      m.trail && dplus ? `Busque ~${dplus} m de D+ — caminhar nas subidas íngremes é estratégia, não fraqueza` : 'Ritmo de conversa (zona 2)',
      'Opcional: 4 × 20s acelerações no final'],
  };
}

export function longRun(p: AthleteProfile, m: AthleteModel, km: number, phase: number, dplus: number): Workout {
  if (m.trail) {
    const eff = half(km + dplus / 100);
    return { title: 'Longão em trilha', km, dplus, steps: [
      `${km} km com ~${dplus} m D+ (≈ ${eff} km-esforço)`,
      'Esforço por percepção: RPE 4–5; caminhe forte nas subidas íngremes',
      phase >= 2 ? 'Treine a nutrição de prova: 30–60 g de carboidrato por hora e hidratação' : 'Trabalhe técnica de descida: passos curtos e olhar à frente',
      `Tempo estimado: ${fmtTime(eff * m.paces.E[1] * 1.15)}`] };
  }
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
