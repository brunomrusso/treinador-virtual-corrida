import type { ISODate, Mode, PlanState } from './types.ts';
import { goalOf } from './goals.ts';

/** Prova realizada, guardada no histórico do atleta (independe do plano: fica mesmo ao trocar de plano). */
export interface RaceResult {
  id: string;
  date: ISODate;
  name: string;
  city?: string | null;
  country?: string | null;
  mode: Mode;
  km: number;
  dplus: number;
  /** Tempo de prova (segundos) */
  timeSec?: number | null;
  /** Colocação, livre: "152º geral", "12º na categoria" */
  position?: string | null;
  note?: string | null;
  /** Tênis usado na prova (texto livre) */
  shoe?: string | null;
  /** Atividade do Strava ligada (mapa, altimetria, parciais) */
  stravaId?: number | null;
}

export type CalendarKind = 'target' | 'B' | 'C' | 'done' | 'unrecorded';

/** Item do calendário de provas: futuras (alvo, B, C), feitas (histórico) e passadas sem resultado registrado. */
export interface CalendarItem {
  key: string;
  date: ISODate;
  name: string;
  city?: string | null;
  country?: string | null;
  mode: Mode;
  km: number;
  dplus: number;
  kind: CalendarKind;
  timeSec?: number | null;
  position?: string | null;
  /** Para abrir: resultado do histórico, prova B/C do plano ou a prova alvo */
  resultId?: string;
  raceId?: string;
  target?: boolean;
  /** Tempo registrado no treino de prova do plano (sugestão ao registrar o resultado) */
  planTimeSec?: number | null;
}

/** Mesmo evento: mesma data e distância parecida (até 15%). */
const sameRace = (a: { date: ISODate; km: number }, b: { date: ISODate; km: number }) =>
  a.date === b.date && Math.abs(a.km - b.km) <= Math.max(a.km, b.km) * 0.15;

/** Monta o calendário: histórico + provas do plano atual. Provas do plano já registradas no histórico não se repetem. */
export function raceCalendar(st: PlanState | null, results: RaceResult[], today: ISODate): CalendarItem[] {
  const items: CalendarItem[] = results.map(r => ({
    key: `h-${r.id}`, date: r.date, name: r.name, city: r.city, country: r.country, mode: r.mode, km: r.km, dplus: r.dplus,
    kind: 'done', timeSec: r.timeSec, position: r.position, resultId: r.id,
  }));
  if (st) {
    const p = st.profile;
    const sessions = st.weeks.flatMap(w => w.sessions);
    const planTime = (date: ISODate, raceId?: string) => {
      const s = sessions.find(x => x.type === 'race' && (raceId ? x.raceId === raceId : x.date === date && !x.raceId));
      return s?.status === 'done' && s.realMin ? Math.round(Number(s.realMin) * 60) : null;
    };
    const plan: CalendarItem[] = [];
    if (goalOf(p) === 'race') {
      const km = p.mode === 'trail' ? Number(p.trailKm) || 0 : Number(p.goalDist) || 0;
      plan.push({ key: 'target', date: p.raceDate, name: p.raceName || (p.mode === 'trail' ? 'Prova de trail' : 'Prova alvo'), city: p.raceCity, country: p.raceCountry,
        mode: p.mode, km, dplus: p.mode === 'trail' ? Number(p.trailDplus) || 0 : 0, kind: 'target', target: true, planTimeSec: planTime(p.raceDate) });
    }
    for (const r of st.races ?? []) plan.push({ key: `r-${r.id}`, date: r.date, name: r.name || 'Prova', city: r.city, country: r.country, mode: r.mode, km: r.km,
      dplus: r.dplus ?? 0, kind: r.priority, raceId: r.id, planTimeSec: planTime(r.date, r.id) });
    for (const it of plan) {
      if (results.some(r => sameRace(r, it))) continue;
      items.push(it.date < today ? { ...it, kind: 'unrecorded' } : it);
    }
  }
  return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
}

export const ROAD_PR_DISTANCES = [
  { km: 5, label: '5 km' }, { km: 10, label: '10 km' }, { km: 21.1, label: 'Meia (21 km)' }, { km: 42.2, label: 'Maratona' },
] as const;

export interface PersonalRecord { label: string; km: number; timeSec: number; date: ISODate; name: string; resultId: string }

/** Recordes pessoais na rua (5, 10, 21 e 42 km; distância dentro de 3%) e a prova de trail mais longa. */
export function personalRecords(results: RaceResult[]): { road: PersonalRecord[]; longestTrail: RaceResult | null } {
  const road: PersonalRecord[] = [];
  for (const d of ROAD_PR_DISTANCES) {
    const best = results
      .filter(r => r.mode === 'road' && r.timeSec && Math.abs(r.km - d.km) <= d.km * 0.03)
      .sort((a, b) => a.timeSec! - b.timeSec!)[0];
    if (best) road.push({ label: d.label, km: d.km, timeSec: best.timeSec!, date: best.date, name: best.name, resultId: best.id });
  }
  const longestTrail = results.filter(r => r.mode === 'trail').sort((a, b) => b.km - a.km)[0] ?? null;
  return { road, longestTrail };
}

/** É recorde? (resultado novo é o melhor tempo na distância) */
export function isPersonalRecord(r: RaceResult, all: RaceResult[]): string | null {
  if (r.mode !== 'road' || !r.timeSec) return null;
  const d = ROAD_PR_DISTANCES.find(x => Math.abs(r.km - x.km) <= x.km * 0.03);
  if (!d) return null;
  const others = all.filter(x => x.id !== r.id && x.mode === 'road' && x.timeSec && Math.abs(x.km - d.km) <= d.km * 0.03);
  return others.every(x => x.timeSec! > r.timeSec!) && others.length ? d.label : null;
}

/** "1:45:12" ou "48:30" a partir de segundos */
export function fmtRaceTime(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** "1:45:12", "1:45", "48:30" → segundos (h:mm:ss ou mm:ss; "1:45" com 1 h assume h:mm quando a prova é longa) */
export function parseRaceTime(s: string, km?: number): number | null {
  const p = s.trim().split(':').map(Number);
  if (!s.trim() || p.some(n => !Number.isFinite(n) || n < 0)) return null;
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return km && km > 15 && p[0] < 24 ? p[0] * 3600 + p[1] * 60 : p[0] * 60 + p[1];
  return null;
}

/** Categoria da prova para filtros e medalhas. Rua nas distâncias oficiais (±3%), ultra acima da maratona, o resto trail ou "outras". */
export type RaceCategory = '5k' | '10k' | '21k' | '42k' | 'trail' | 'ultra' | 'other';
export const RACE_CATEGORIES: { id: RaceCategory; label: string }[] = [
  { id: '5k', label: '5K' }, { id: '10k', label: '10K' }, { id: '21k', label: '21K' }, { id: '42k', label: '42K' },
  { id: 'trail', label: 'Trail' }, { id: 'ultra', label: 'Ultra' }, { id: 'other', label: 'Outras' },
];

export function raceCategory(r: Pick<RaceResult, 'km' | 'mode'>): RaceCategory {
  if (r.km > 42.2 * 1.03) return 'ultra';
  if (r.mode === 'trail') return 'trail';
  const near = (d: number) => Math.abs(r.km - d) <= d * 0.03;
  return near(5) ? '5k' : near(10) ? '10k' : near(21.1) ? '21k' : near(42.2) ? '42k' : 'other';
}

/**
 * Valor para comparar provas da mesma categoria (menor = melhor).
 * Rua: tempo. Trail, ultra e outras: ritmo-esforço (segundos por km-esforço, km + D+/100), que compara percursos diferentes.
 */
export function raceScore(r: RaceResult): number | null {
  if (!r.timeSec) return null;
  const cat = raceCategory(r);
  if (cat === '5k' || cat === '10k' || cat === '21k' || cat === '42k') return r.timeSec;
  return r.timeSec / (r.km + (r.dplus || 0) / 100);
}

/** Medalhas: 1º, 2º e 3º melhores de cada categoria (só provas com tempo). */
export function raceMedals(results: RaceResult[]): Map<string, 1 | 2 | 3> {
  const out = new Map<string, 1 | 2 | 3>();
  for (const { id } of RACE_CATEGORIES) {
    results.filter(r => raceCategory(r) === id && raceScore(r) != null)
      .sort((a, b) => raceScore(a)! - raceScore(b)!)
      .slice(0, 3).forEach((r, i) => out.set(r.id, (i + 1) as 1 | 2 | 3));
  }
  return out;
}

export type ResultSort = 'recent' | 'oldest' | 'best' | 'longest';

/** Filtra por categoria (ou todas) e ordena. "Melhor" usa o mesmo critério das medalhas. */
export function filterResults(results: RaceResult[], cat: RaceCategory | 'all', sort: ResultSort): RaceResult[] {
  const list = results.filter(r => cat === 'all' || raceCategory(r) === cat);
  const by: Record<ResultSort, (a: RaceResult, b: RaceResult) => number> = {
    recent: (a, b) => (a.date < b.date ? 1 : -1),
    oldest: (a, b) => (a.date < b.date ? -1 : 1),
    best: (a, b) => (raceScore(a) ?? Infinity) - (raceScore(b) ?? Infinity) || (a.date < b.date ? 1 : -1),
    longest: (a, b) => b.km - a.km || b.dplus - a.dplus,
  };
  return [...list].sort(by[sort]);
}

/** Números do histórico (do filtro atual): provas, km, D+ e ultras. */
export function historyTotals(results: RaceResult[]) {
  return {
    count: results.length,
    km: Math.round(results.reduce((a, r) => a + r.km, 0)),
    dplus: results.reduce((a, r) => a + (r.dplus || 0), 0),
    ultras: results.filter(r => raceCategory(r) === 'ultra').length,
    countries: new Set(results.map(r => (r.country || 'Brasil').trim().toLowerCase())).size,
  };
}
