/** Uma parcial (km do Strava) ou volta do relógio: distância, tempo em movimento, desnível e FC média. */
export interface Split { km: number; sec: number; elev: number; hr: number | null; /** tempo em movimento (voltas) */ mov?: number }

/** Volta em que a pessoa ficou praticamente parada (pausa entre tiros): menos de 50 m. */
export const isStop = (s: Split) => s.km < 0.05;

/** Ritmo em min/km. */
export const splitPace = (s: Split) => s.sec / 60 / Math.max(s.km, 0.01);

/**
 * As voltas valem a pena mostrar quando foram marcadas no relógio (tiros, blocos):
 * mais de uma e não são só o auto-lap de 1 km (que repete as parciais).
 */
export function lapsAreUseful(laps: Split[]): boolean {
  if (laps.length < 2 || laps.length > 80) return false;
  const body = laps.slice(0, -1);
  const autoKm = body.every(l => Math.abs(l.km - 1) < 0.05) || body.every(l => Math.abs(l.km - 1.609) < 0.05);
  return !autoKm;
}

export interface SplitSummary { avgPace: number; fastest: number; slowest: number; minPace: number; maxPace: number; avgHr: number | null }

/**
 * Ritmo médio, parcial mais rápida/lenta (índices) e FC média ponderada pelo tempo.
 * Ignora pedaços menores que `minKm` (300 m por padrão; nas voltas de tiro use menos, ex. 0,1).
 */
export function splitSummary(list: Split[], minKm = 0.3): SplitSummary | null {
  if (!list.length) return null;
  const moving = list.filter(s => !isStop(s)); // pausas paradas não entram no ritmo médio
  const km = moving.reduce((a, s) => a + s.km, 0), sec = moving.reduce((a, s) => a + s.sec, 0);
  const valid = list.map((s, i) => ({ i, p: splitPace(s), ok: s.km >= minKm })).filter(x => x.ok);
  const pool = valid.length ? valid : list.map((s, i) => ({ i, p: splitPace(s), ok: true }));
  const fastest = pool.reduce((a, b) => (b.p < a.p ? b : a)), slowest = pool.reduce((a, b) => (b.p > a.p ? b : a));
  const withHr = list.filter(s => s.hr);
  const hrSec = withHr.reduce((a, s) => a + s.sec, 0);
  return {
    avgPace: sec / 60 / Math.max(km, 0.01), fastest: fastest.i, slowest: slowest.i, minPace: fastest.p, maxPace: slowest.p,
    avgHr: hrSec ? Math.round(withHr.reduce((a, s) => a + s.hr! * s.sec, 0) / hrSec) : null,
  };
}

/**
 * Ponto do perfil da corrida: [km, altitude (m), FC (bpm), segundos desde o início, latitude, longitude].
 * Altitude, FC e posição podem faltar (esteira sem GPS, corrida sem medir FC). Perfis antigos têm menos campos.
 */
export type ProfilePoint = [number, number | null, (number | null)?, number?, (number | null)?, (number | null)?];

/**
 * Ritmo (min/km) em cada ponto, suavizado numa janela de ~200 m para o GPS não fazer a linha piscar.
 * null quando não há tempo ou o trecho está parado.
 */
export function paceSeries(p: ProfilePoint[], windowKm = 0.2): (number | null)[] {
  return p.map((pt, i) => {
    let a = i, b = i;
    while ((p[b][0] - p[a][0]) < windowKm && (a > 0 || b < p.length - 1)) {
      if (a > 0) a--;
      if (b < p.length - 1 && p[b][0] - p[a][0] < windowKm) b++;
    }
    const dk = p[b][0] - p[a][0], dt = (p[b][3] ?? NaN) - (p[a][3] ?? NaN);
    if (!(dk > 0.02) || !(dt > 0)) return null;
    const pace = dt / 60 / dk;
    return pace > 30 ? null : pace; // mais lento que 30 min/km: parado
  });
}

/** Valor no percentil q (0–1) de uma lista, ignorando null. */
export function percentile(xs: (number | null)[], q: number): number | null {
  const v = xs.filter((x): x is number => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))))];
}

/** Intervalo em km de cada parcial/volta (acumulado), para destacar o trecho no mapa. */
export function splitRanges(list: Split[]): { from: number; to: number }[] {
  let acc = 0;
  return list.map(s => { const r = { from: acc, to: acc + s.km }; acc += s.km; return r; });
}

/** Altitude mínima/máxima e subida/descida acumuladas (com filtro de 2 m para não somar ruído do GPS). */
export function profileStats(p: ProfilePoint[]) {
  const pts = p.filter(x => x[1] != null) as [number, number, ...unknown[]][];
  if (pts.length < 2) return null;
  let gain = 0, loss = 0, ref = pts[0][1];
  for (const [, a] of pts) {
    if (a - ref >= 2) { gain += a - ref; ref = a; }
    else if (ref - a >= 2) { loss += ref - a; ref = a; }
  }
  const alts = pts.map(x => x[1]);
  return { min: Math.min(...alts), max: Math.max(...alts), gain: Math.round(gain), loss: Math.round(loss), km: p[p.length - 1][0] };
}

/** Limites das zonas de FC (bpm): [min, max] de Z1..Z5. */
export type HrBounds = { min: number; max: number }[];

/**
 * FC da corrida: mínima, máxima, média ponderada pelo tempo e, com as zonas do atleta, segundos em cada zona.
 * Sem o tempo de cada ponto (perfis antigos), pondera pela distância.
 */
export function hrStats(p: ProfilePoint[], zones?: HrBounds | null) {
  const pts = p.filter(x => x[2] != null && (x[2] as number) > 0);
  if (pts.length < 5) return null;
  const w = (i: number) => {
    const a = pts[i], b = pts[i + 1] ?? pts[i];
    return a[3] != null && b[3] != null ? Math.max(0, (b[3] as number) - (a[3] as number)) : Math.max(0, b[0] - a[0]) * 360;
  };
  let tot = 0, sum = 0;
  const inZone = [0, 0, 0, 0, 0];
  pts.forEach((x, i) => {
    const hr = x[2] as number, dt = w(i);
    tot += dt; sum += hr * dt;
    if (zones?.length === 5) {
      let z = zones.findIndex(b => hr <= b.max);
      if (z < 0) z = 4;
      inZone[z] += dt;
    }
  });
  const hrs = pts.map(x => x[2] as number);
  return {
    min: Math.min(...hrs), max: Math.max(...hrs), avg: tot ? Math.round(sum / tot) : Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length),
    timeInZone: zones?.length === 5 ? inZone.map(Math.round) : null, totalSec: Math.round(tot),
  };
}

/** Índice do ponto mais próximo de uma distância (km), para o cursor dos gráficos. */
export function pointAt(p: ProfilePoint[], km: number): number {
  if (!p.length) return -1;
  let lo = 0, hi = p.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (p[mid][0] < km) lo = mid + 1; else hi = mid; }
  return lo > 0 && Math.abs(p[lo - 1][0] - km) < Math.abs(p[lo][0] - km) ? lo - 1 : lo;
}

export type LapStatus = 'ok' | 'fast' | 'slow';
export interface LapTargets {
  /** pace: o treino tinha ritmo-alvo e cada tiro é avaliado; effort: treino por esforço, só os fatos (sem veredito) */
  mode: 'pace' | 'effort';
  /** faixa do alvo (modo pace) */
  fast: number; slow: number;
  /** quais voltas são tiros (o resto é aquecimento, recuperação, desaquecimento, paradas) */
  work: boolean[];
  status: (LapStatus | null)[];
  okCount: number; workCount: number;
  /** ritmo dos tiros: mais rápido, mais lento, médio (ponderado pela distância) e variação entre eles (%) */
  workFast: number; workSlow: number; workAvg: number; spreadPct: number;
}

/**
 * Separa os tiros das demais voltas: ordena pelo ritmo e corta no PRIMEIRO salto grande (≥ 15%) a partir do mais
 * rápido — assim uma parada longa no meio do treino não puxa recuperações para o grupo dos tiros.
 * Só dá veredito (✓/rápido/lento) quando o treino tinha ritmo-alvo (`target`); sem alvo, devolve só os números.
 */
export function lapTargets(laps: Split[], target: { fast: number; slow: number } | null): LapTargets | null {
  const idx = laps.map((l, i) => ({ i, p: splitPace(l) })).filter(x => laps[x.i].km >= 0.05 && isFinite(x.p));
  if (idx.length < 3) return null;
  const sorted = [...idx].sort((a, b) => a.p - b.p);
  let cut = -1;
  for (let k = 0; k < sorted.length - 1; k++) {
    if (sorted[k + 1].p / sorted[k].p >= 1.15) { cut = k; break; }
  }
  if (cut < 1 || cut >= sorted.length - 1) return null; // sem 2+ tiros e 1+ volta lenta: não é treino de tiros
  const workSet = new Set(sorted.slice(0, cut + 1).map(x => x.i));
  const work = laps.map((_, i) => workSet.has(i));
  const wl = laps.filter((_, i) => work[i]);
  const wp = wl.map(splitPace);
  const workAvg = wl.reduce((a, l) => a + l.sec, 0) / 60 / wl.reduce((a, l) => a + l.km, 0);
  const workFast = Math.min(...wp), workSlow = Math.max(...wp);
  const base = { work, okCount: 0, workCount: workSet.size, workFast, workSlow, workAvg, spreadPct: Math.round(((workSlow - workFast) / workAvg) * 100) };
  if (!target) return { ...base, mode: 'effort', fast: 0, slow: 0, status: laps.map(() => null) };
  const fast = target.fast * 0.97, slow = target.slow * 1.03;
  const status = laps.map((l, i): LapStatus | null => {
    if (!work[i]) return null;
    const p = splitPace(l);
    return p < fast ? 'fast' : p > slow ? 'slow' : 'ok';
  });
  return { ...base, mode: 'pace', fast, slow, status, okCount: status.filter(x => x === 'ok').length };
}
