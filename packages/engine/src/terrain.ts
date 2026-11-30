import type { AthleteProfile, ISODate, SessionVariant, Terrain } from './types.ts';
import type { AthleteModel } from './model.ts';
import { clamp, half } from './model.ts';
import { weekday } from './dates.ts';
import { fmtPace, fmtTime } from './pace.ts';

/** Tipos de treino de trail que têm versão para trilha, esteira e rua. */
export type TrailKind =
  | 'easy' | 'long' | 'hills_short' | 'hills_short_soft' | 'hills_cont' | 'fartlek'
  | 'hills_down' | 'hike' | 'flat_threshold' | 'activation';

export const TERRAIN_LABEL: Record<Terrain, string> = { trail: 'Trilha', treadmill: 'Esteira', road: 'Rua' };
export const TERRAINS: Terrain[] = ['trail', 'treadmill', 'road'];

/** Terreno padrão do dia: trilha nos dias com acesso; senão esteira (se tiver) ou rua. */
export function defaultTerrain(p: AthleteProfile, date: ISODate): Terrain {
  if (!p.trailDays || p.trailDays.includes(weekday(date))) return 'trail';
  return p.treadmill ? 'treadmill' : 'road';
}

/** Inclinação (%) que gera o D+ pedido em `km` de esteira: 1% em 1 km = 10 m. */
const inclineFor = (dplus: number, km: number, max: number) => clamp(Math.round(dplus / Math.max(1, km * 10)), 1, max);

type Mains = Record<Terrain, string>;
const QUALITY_TITLES: Partial<Record<TrailKind, Mains>> = {
  hills_short: { trail: 'Subidas curtas', treadmill: 'Subidas na esteira', road: 'Subidas em ladeira' },
  hills_short_soft: { trail: 'Subidas curtas', treadmill: 'Subidas na esteira', road: 'Subidas em ladeira' },
  hills_cont: { trail: 'Subida contínua', treadmill: 'Subida contínua na esteira', road: 'Subida longa na rua' },
  fartlek: { trail: 'Fartlek em trilha', treadmill: 'Fartlek na esteira', road: 'Fartlek na rua' },
  hills_down: { trail: 'Subidas longas + descida técnica', treadmill: 'Subidas longas na esteira', road: 'Subidas e descidas em ladeira' },
  hike: { trail: 'Power hiking', treadmill: 'Power hiking na esteira', road: 'Power hiking na escadaria' },
  flat_threshold: { trail: 'Limiar no plano', treadmill: 'Limiar na esteira', road: 'Limiar na rua' },
  activation: { trail: 'Ativação em subida', treadmill: 'Ativação na esteira', road: 'Ativação em ladeira' },
};
function qualityMains(kind: TrailKind, m: AthleteModel): Mains {
  const T = fmtPace(m.paces.T);
  switch (kind) {
    case 'hills_short': return {
      trail: '10 × 45s subida forte (RPE 8), volta trotando',
      treadmill: "10 × 45s forte a 8–10% de inclinação, 1'15 trote a 1%",
      road: '10 × 45s em ladeira forte, volta trotando. Sem ladeira: escadaria, 10 × 45s subindo forte' };
    case 'hills_short_soft': return {
      trail: '6 × 30s subida firme (RPE 7), volta caminhando',
      treadmill: "6 × 30s firme a 6–8% de inclinação, 1'30 caminhando a 1%",
      road: '6 × 30s em ladeira ou escada, volta caminhando' };
    case 'hills_cont': return {
      trail: "3 × 8' subindo em esforço de limiar (RPE 7), descida trotando controlada",
      treadmill: "3 × 8' a 6–8% de inclinação em esforço de limiar (RPE 7), 3' trote a 1%",
      road: `3 × 8' em ladeira longa (RPE 7). Sem ladeira longa: 3 × 8' no plano em ${T}/km, rec 2'` };
    case 'fartlek': return {
      trail: "8 × 2' forte / 2' leve em terreno ondulado",
      treadmill: "8 × 2' forte a 4–6% / 2' leve a 1%",
      road: "8 × 2' forte / 2' leve, de preferência em percurso com subidas" };
    case 'hills_down': return {
      trail: "5 × 4' subida forte (RPE 8) + descida técnica em ritmo de prova",
      treadmill: "5 × 4' a 8–10% de inclinação (RPE 8), 2' trote a 1%. A esteira não treina descida: no fim, 3 × 12 step-downs lentos em cada perna",
      road: "5 × 4' em ladeira forte (RPE 8) e desça a ladeira em ritmo firme, passos curtos — treina a descida" };
    case 'hike': return {
      trail: "6 × 3' subida caminhando forte (mãos nos joelhos ou bastão), volta trotando",
      treadmill: "6 × 3' caminhada forte a 12–15% de inclinação (sem segurar no apoio), 2' a 3%",
      road: "Escadaria ou ladeira íngreme: 6 × 3' subindo em caminhada forte, desce devagar" };
    case 'flat_threshold': return {
      trail: `3 × 2 km em ${T}/km num trecho plano, rec 2'`,
      treadmill: `3 × 2 km em ${T}/km a 1%, rec 2'`,
      road: `3 × 2 km em ${T}/km, rec 2'` };
    case 'activation': return {
      trail: '6 × 30s subida forte, recupera descendo',
      treadmill: "6 × 30s forte a 8% de inclinação, 1'30 trote a 1%",
      road: '6 × 30s em ladeira forte, recupera descendo' };
    default: return { trail: '', treadmill: '', road: '' };
  }
}

export interface VariantInput { kind: TrailKind; title: string; km: number; dplus: number; phase: number; wu?: number; cd?: number; runWalk?: string[] }

/** Gera as três versões (trilha, esteira, rua) de um treino de trail. */
export function trailVariants(p: AthleteProfile, m: AthleteModel, v: VariantInput): Record<Terrain, SessionVariant> {
  const E = `${fmtPace(m.paces.E[0])}–${fmtPace(m.paces.E[1])}/km`;
  const { km, dplus: d } = v;
  const nutrition = v.phase >= 2 ? 'Treine a nutrição de prova: 30–60 g de carboidrato por hora e hidratação' : null;
  const clean = (a: (string | null | false)[]) => a.filter(Boolean) as string[];

  if (v.kind === 'easy') {
    if (v.runWalk) {
      const extra: Record<Terrain, string> = { trail: 'Em trilha leve, sem trechos técnicos', treadmill: 'Na esteira, com 1% de inclinação', road: 'Na rua, em percurso plano' };
      return Object.fromEntries((['trail', 'treadmill', 'road'] as Terrain[]).map(t => [t, { title: v.title, km, dplus: t === 'road' ? 0 : d, steps: [...v.runWalk!, extra[t]] }])) as Record<Terrain, SessionVariant>;
    }
    const inc = inclineFor(d, km, 8);
    return {
      trail: { title: 'Rodagem em trilha', km, dplus: d, steps: clean([`${km} km em esforço leve (RPE 3–4)`, d ? `Busque ~${d} m de D+ — caminhar nas subidas íngremes é estratégia, não fraqueza` : 'Terreno fácil, sem forçar', 'Opcional: 4 × 20s acelerações no final']) },
      treadmill: { title: 'Rodagem na esteira', km, dplus: km * inc * 10, steps: [`${km} km leve (${E}) com ${inc}% de inclinação (≈ ${km * inc * 10} m D+)`, 'Use no mínimo 1% de inclinação: compensa a falta de vento', 'Opcional: 4 × 20s acelerações no final'] },
      road: { title: 'Rodagem na rua', km, dplus: Math.round(d / 2 / 10) * 10, steps: clean([`${km} km em ${E}`, d ? 'Se puder, inclua ladeiras no percurso' : 'Ritmo de conversa (zona 2)', 'Opcional: 4 × 20s acelerações no final']) },
    };
  }

  if (v.kind === 'long') {
    const eff = half(km + d / 100);
    const inc = inclineFor(d, km, 10);
    const roadKm = half(km + d / 200);
    return {
      trail: { title: 'Longão em trilha', km, dplus: d, steps: clean([`${km} km com ~${d} m D+ (≈ ${eff} km-esforço)`, 'Esforço por percepção: RPE 4–5; caminhe forte nas subidas íngremes', nutrition || 'Trabalhe técnica de descida: passos curtos e olhar à frente', `Tempo estimado: ${fmtTime(eff * m.paces.E[1] * 1.15)}`]) },
      treadmill: { title: 'Longão na esteira', km, dplus: km * inc * 10, steps: clean([
        `${km} km com média de ${inc}% de inclinação (≈ ${km * inc * 10} m D+)`,
        `Blocos de 10': alterne 2% e ${Math.min(inc * 2, 14)}%; nos blocos íngremes, caminhe rápido (treina power hiking)`,
        km > 16 ? 'Esteira cansa a cabeça: se puder, faça metade aqui e metade na rua' : 'Esforço RPE 4–5',
        nutrition]) },
      road: { title: 'Longão na rua', km: roadKm, dplus: Math.round(d / 2 / 10) * 10, steps: clean([
        `${roadKm} km em ${E} procurando ladeiras e pontes`,
        'A distância é um pouco maior para compensar a subida que falta',
        "Se tiver escadaria no caminho, faça 10' subindo e descendo no meio do longão",
        nutrition]) },
    };
  }

  const mains = qualityMains(v.kind, m);
  const wu = v.wu ?? 2, cd = v.cd ?? 1.5;
  const mk = (t: Terrain, title: string, dplus: number): SessionVariant => ({
    title, km, dplus, steps: [
      `Aquecimento: ${wu} km leve (${E})${t === 'treadmill' ? ' a 1%' : ''} + mobilidade`,
      mains[t], `Desaquecimento: ${cd} km bem leve`, `Total ≈ ${km} km`],
  });
  const flat = v.kind === 'flat_threshold';
  const titles = QUALITY_TITLES[v.kind] ?? { trail: v.title, treadmill: v.title, road: v.title };
  return {
    trail: mk('trail', titles.trail, d),
    treadmill: mk('treadmill', titles.treadmill, flat ? 0 : d),
    road: mk('road', titles.road, flat ? 0 : Math.round(d / 2 / 10) * 10),
  };
}
