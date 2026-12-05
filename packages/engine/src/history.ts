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

// ---------- Evolução, edições da mesma prova e conquistas ----------

const STOP = new Set(['maratona', 'marathon', 'meia', 'half', 'internacional', 'international', 'corrida', 'run', 'running', 'race', 'trail', 'ultra',
  'de', 'da', 'do', 'das', 'dos', 'e', 'the', 'by', 'of', 'km', 'k', 'treino', 'rp', 'pb', 'prova', 'edicao', 'brasil', 'brazil']);
/** Palavras que identificam o evento (sem ano, número da edição, distância e palavras genéricas) */
export function eventTokens(name: string): string[] {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !/\d/.test(w) && !STOP.has(w));
}

/** Mesma prova em outro ano: mesma categoria e nomes parecidos (metade ou mais das palavras em comum). */
export function sameEvent(a: RaceResult, b: RaceResult): boolean {
  if (a.id === b.id || raceCategory(a) !== raceCategory(b)) return false;
  const ta = new Set(eventTokens(a.name)), tb = new Set(eventTokens(b.name));
  if (!ta.size || !tb.size) return false;
  const common = [...ta].filter(w => tb.has(w)).length;
  return common / Math.min(ta.size, tb.size) >= 0.5 && common / Math.max(ta.size, tb.size) >= 0.34;
}

/** Outras edições da mesma prova, da mais antiga para a mais nova */
export const editionsOf = (r: RaceResult, all: RaceResult[]) => all.filter(x => sameEvent(r, x)).sort((a, b) => (a.date < b.date ? -1 : 1));

/** Pontos da evolução numa categoria (em ordem de data), marcando quando bateu recorde. */
export function progression(results: RaceResult[], cat: RaceCategory) {
  let best = Infinity;
  return results.filter(r => raceCategory(r) === cat && raceScore(r) != null)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map(r => { const s = raceScore(r)!; const pr = s < best; if (pr) best = s; return { id: r.id, date: r.date, name: r.name, score: s, timeSec: r.timeSec!, pr, best }; });
}

export interface Achievement { id: string; /** Sigla curta para o selo (monocromático) */ badge: string; title: string; desc: string; done: boolean; progress?: { cur: number; goal: number } }

/** Conquistas do histórico de provas */
export function achievements(results: RaceResult[]): Achievement[] {
  const n = results.length;
  const cat = (c: RaceCategory) => results.filter(r => raceCategory(r) === c);
  const best = (c: RaceCategory) => Math.min(...cat(c).map(r => r.timeSec ?? Infinity));
  const dplusTotal = results.reduce((a, r) => a + (r.dplus || 0), 0);
  const cities = new Set(results.map(r => r.city?.trim().toLowerCase()).filter(Boolean)).size;
  const countries = new Set(results.map(r => (r.country?.trim() || 'Brasil').toLowerCase())).size;
  const abroad = results.some(r => r.country && !/^bra[sz]il$/i.test(r.country.trim()));
  const count = (id: string, badge: string, title: string, goal: number, cur: number, desc: string): Achievement =>
    ({ id, badge, title, desc, done: cur >= goal, progress: { cur: Math.min(cur, goal), goal } });
  return [
    count('first', '1ª', 'Primeira prova', 1, n, 'Registre sua primeira prova'),
    count('races10', '10', '10 provas', 10, n, 'Dez provas no histórico'),
    count('races25', '25', '25 provas', 25, n, 'Vinte e cinco provas no histórico'),
    count('half', '21K', 'Primeira meia', 1, cat('21k').length, 'Complete uma meia maratona'),
    count('marathon', '42K', 'Maratonista', 1, cat('42k').length, 'Complete uma maratona'),
    count('marathon5', '5×42', '5 maratonas', 5, cat('42k').length, 'Cinco maratonas completas'),
    count('ultra', 'ULTRA', 'Primeira ultra', 1, cat('ultra').length, 'Complete uma prova acima de 42 km'),
    count('ultra100', '100K', '100 km', 1, results.filter(r => r.km >= 100).length, 'Complete uma prova de 100 km ou mais'),
    { id: 'sub50', badge: '<50', title: '10 km sub-50', desc: '10 km abaixo de 50 minutos', done: best('10k') < 50 * 60 },
    { id: 'sub2', badge: '<2h', title: 'Meia sub-2h', desc: 'Meia maratona abaixo de 2 horas', done: best('21k') < 2 * 3600 },
    { id: 'sub4', badge: '<4h', title: 'Maratona sub-4h', desc: 'Maratona abaixo de 4 horas', done: best('42k') < 4 * 3600 },
    { id: 'sub330', badge: '3:30', title: 'Maratona sub-3h30', desc: 'Maratona abaixo de 3h30', done: best('42k') < 3.5 * 3600 },
    { id: 'climb1000', badge: '1000↑', title: '1.000 m de subida', desc: 'Uma prova com 1.000 m de D+ ou mais', done: results.some(r => r.dplus >= 1000) },
    count('climb10k', '8849', 'Everest de provas', 8849, dplusTotal, 'Some a altura do Everest (8.849 m) em D+ de provas'),
    count('cities', '5 CID', 'Viajante', 5, cities, 'Provas em 5 cidades diferentes'),
    { id: 'abroad', badge: 'INT', title: 'Internacional', desc: 'Uma prova fora do Brasil', done: abroad },
    count('countries', '3 PAÍS', '3 países', 3, countries, 'Provas em 3 países'),
  ];
}
