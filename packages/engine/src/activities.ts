import type { ISODate, PlanState, Session, Terrain } from './types.ts';
import { diffDays } from './dates.ts';
import { setSessionStatus } from './plan.ts';

/** Atividade realizada, já normalizada (vinda do Strava ou de outro serviço). */
export interface Activity {
  id: number;
  date: ISODate;          // data local da atividade
  name?: string;
  sportType: string;      // Run, TrailRun, VirtualRun...
  km: number;
  movingMin: number;
  elevGain: number;       // m
  avgHr?: number | null;  // FC média (bpm), se o relógio mediu
  hasGps?: boolean;       // tem trajeto (mapa)
  trainer?: boolean;      // marcada como feita em aparelho (esteira)
}

/** Desnível por km a partir do qual uma corrida "comum" provavelmente foi em trilha ou morro. */
export const TRAIL_GUESS_M_PER_KM = 25;

/**
 * Onde a corrida foi feita, pelas pistas do Strava:
 * - "Trail Run" → trilha; corrida virtual, em aparelho ou sem GPS → esteira; corrida comum com GPS → rua.
 * - Corrida comum com muito desnível (≥ 25 m/km): continua rua, mas com palpite "trilha" para o atleta confirmar.
 */
export function detectTerrain(acts: Activity[]): { terrain: Terrain; guess: Terrain | null } {
  const km = acts.reduce((a, x) => a + x.km, 0);
  if (acts.some(a => a.sportType === 'TrailRun')) return { terrain: 'trail', guess: null };
  if (acts.every(a => a.sportType === 'VirtualRun' || a.trainer || a.hasGps === false)) return { terrain: 'treadmill', guess: null };
  const mPerKm = km > 0 ? acts.reduce((a, x) => a + x.elevGain, 0) / km : 0;
  return { terrain: 'road', guess: mPerKm >= TRAIL_GUESS_M_PER_KM ? 'trail' : null };
}

export const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];

export interface MatchResult { state: PlanState; matched: { sessionId: string; activityIds: number[] }[]; unmatched: Activity[] }

/**
 * Casa corridas realizadas com os treinos do plano e marca como feitos.
 * - Mesmo dia primeiro; senão, um treino pendente até 1 dia antes/depois (quem trocou o dia sem avisar).
 * - Várias corridas no mesmo dia somam (ex.: dois períodos).
 * - Nunca sobrescreve um treino que o atleta marcou à mão nem reaproveita uma atividade já usada.
 */
export function matchActivities(st: PlanState, activities: Activity[], today: ISODate): MatchResult {
  const used = new Set(st.weeks.flatMap(w => w.sessions).flatMap(s => s.activityIds ?? []));
  const runs = activities.filter(a => RUN_TYPES.includes(a.sportType) && !used.has(a.id) && a.date <= today && a.date >= st.planStart);
  const byDate = new Map<ISODate, Activity[]>();
  for (const a of runs) byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);

  let state = st;
  const matched: MatchResult['matched'] = [];
  const unmatched: Activity[] = [];
  const sessions = () => state.weeks.flatMap(w => w.sessions);
  const open = (s: Session) => s.status !== 'done';

  for (const [date, acts] of [...byDate.entries()].sort()) {
    const candidates = sessions().filter(s => open(s) && Math.abs(diffDays(s.date, date)) <= 1)
      .sort((a, b) => Math.abs(diffDays(a.date, date)) - Math.abs(diffDays(b.date, date)));
    const target = candidates[0];
    if (!target) { unmatched.push(...acts); continue; }
    const km = Math.round(acts.reduce((x, a) => x + a.km, 0) * 10) / 10;
    state = setSessionStatus(state, target.id, 'done', {
      realKm: km,
      realMin: Math.round(acts.reduce((x, a) => x + a.movingMin, 0)),
      realDplus: Math.round(acts.reduce((x, a) => x + a.elevGain, 0)),
      realAvgHr: (() => { const w = acts.filter(a => a.avgHr); const t = w.reduce((x, a) => x + a.movingMin, 0); return t ? Math.round(w.reduce((x, a) => x + a.avgHr! * a.movingMin, 0) / t) : null; })(),
      source: 'strava', activityIds: acts.map(a => a.id),
      ...(() => { const t = detectTerrain(acts); return { realTerrain: t.terrain, terrainGuess: t.guess }; })(),
    });
    matched.push({ sessionId: target.id, activityIds: acts.map(a => a.id) });
  }
  return { state, matched, unmatched };
}

/** Treinos ligados ao Strava antes da detecção de terreno: preenche onde foram feitos (uma vez). */
export function backfillTerrain(st: PlanState, activities: Activity[]): PlanState {
  const byId = new Map(activities.map(a => [a.id, a]));
  let changed = false;
  const weeks = st.weeks.map(w => ({ ...w, sessions: w.sessions.map(s => {
    if (s.status !== 'done' || s.source !== 'strava' || s.realTerrain || !s.activityIds?.length) return s;
    const acts = s.activityIds.map(id => byId.get(id)).filter((a): a is Activity => !!a);
    if (acts.length !== s.activityIds.length) return s;
    changed = true;
    const t = detectTerrain(acts);
    return { ...s, realTerrain: t.terrain, terrainGuess: t.guess };
  }) }));
  return changed ? { ...st, weeks } : st;
}

/** Nome em português do esporte (tipos do Strava). */
const SPORT_LABEL: Record<string, string> = {
  WeightTraining: 'Musculação', Workout: 'Treino', Crossfit: 'Crossfit', HighIntensityIntervalTraining: 'HIIT',
  Ride: 'Pedal', VirtualRide: 'Pedal indoor', MountainBikeRide: 'Mountain bike', GravelRide: 'Pedal gravel', EBikeRide: 'E-bike', EMountainBikeRide: 'E-bike MTB',
  Swim: 'Natação', Walk: 'Caminhada', Hike: 'Caminhada em trilha', Yoga: 'Yoga', Pilates: 'Pilates', Elliptical: 'Elíptico',
  StairStepper: 'Escada', Rowing: 'Remo', VirtualRow: 'Remo indoor', Canoeing: 'Canoagem', Kayaking: 'Caiaque', StandUpPaddling: 'Stand up paddle',
  Surfing: 'Surfe', Soccer: 'Futebol', Tennis: 'Tênis', Padel: 'Padel', Squash: 'Squash', Badminton: 'Badminton', Pickleball: 'Pickleball',
  TableTennis: 'Tênis de mesa', Basketball: 'Basquete', Volleyball: 'Vôlei', RockClimbing: 'Escalada', AlpineSki: 'Esqui', NordicSki: 'Esqui nórdico',
  BackcountrySki: 'Esqui fora de pista', Snowboard: 'Snowboard', IceSkate: 'Patinação no gelo', InlineSkate: 'Patins', Skateboard: 'Skate',
  Golf: 'Golfe', Sail: 'Vela', Windsurf: 'Windsurf', Kitesurf: 'Kitesurf', Wheelchair: 'Cadeira de rodas', Handcycle: 'Handbike',
  Velomobile: 'Velomóvel', Run: 'Corrida', TrailRun: 'Corrida em trilha', VirtualRun: 'Corrida na esteira',
};
export const sportLabel = (type: string) => SPORT_LABEL[type] ?? type.replace(/([a-z])([A-Z])/g, '$1 $2');
export const isRun = (a: Pick<Activity, 'sportType'>) => RUN_TYPES.includes(a.sportType);

/**
 * Outros treinos (musculação, pedal, natação...) entre duas datas, do mais antigo ao mais novo.
 * Só para mostrar: não entram no volume, na aderência nem na avaliação da semana.
 */
export function otherActivities(acts: Activity[], from: ISODate, to: ISODate): Activity[] {
  return acts.filter(a => !isRun(a) && a.date >= from && a.date <= to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
}
