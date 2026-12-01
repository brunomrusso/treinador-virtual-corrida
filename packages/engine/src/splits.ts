/** Uma parcial (km do Strava) ou volta do relógio: distância, tempo em movimento, desnível e FC média. */
export interface Split { km: number; sec: number; elev: number; hr: number | null }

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
  const km = list.reduce((a, s) => a + s.km, 0), sec = list.reduce((a, s) => a + s.sec, 0);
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

/** Ponto do perfil de altimetria: [km, altitude em m]. */
export type ProfilePoint = [number, number];

/** Altitude mínima/máxima e subida/descida acumuladas (com filtro de 2 m para não somar ruído do GPS). */
export function profileStats(p: ProfilePoint[]) {
  if (p.length < 2) return null;
  let gain = 0, loss = 0, ref = p[0][1];
  for (const [, a] of p) {
    if (a - ref >= 2) { gain += a - ref; ref = a; }
    else if (ref - a >= 2) { loss += ref - a; ref = a; }
  }
  const alts = p.map(x => x[1]);
  return { min: Math.min(...alts), max: Math.max(...alts), gain: Math.round(gain), loss: Math.round(loss), km: p[p.length - 1][0] };
}

export type LapStatus = 'ok' | 'fast' | 'slow';
export interface LapTargets {
  /** pace: compara com a faixa de ritmo do treino; consistency: em subida/trilha, compara com a média dos próprios tiros */
  mode: 'pace' | 'consistency';
  fast: number; slow: number;
  /** quais voltas são tiros (o resto é aquecimento, recuperação, desaquecimento) */
  work: boolean[];
  status: (LapStatus | null)[];
  okCount: number; workCount: number;
}

/**
 * Separa os tiros das recuperações pelo maior "salto" de ritmo entre as voltas e avalia cada tiro:
 * no plano, contra a faixa de ritmo do treino (com 3% de folga); em subida/trilha, contra a média dos tiros (±5%),
 * porque a inclinação muda o ritmo. Sem pelo menos 2 tiros, não avalia.
 */
export function lapTargets(laps: Split[], target: { fast: number; slow: number } | null, hilly: boolean): LapTargets | null {
  const idx = laps.map((l, i) => ({ i, p: splitPace(l) })).filter(x => laps[x.i].km >= 0.05 && isFinite(x.p));
  if (idx.length < 3) return null;
  const sorted = [...idx].sort((a, b) => a.p - b.p);
  let gap = 0, cut = -1;
  for (let k = 0; k < sorted.length - 1; k++) {
    const g = sorted[k + 1].p / sorted[k].p;
    if (g > gap) { gap = g; cut = k; }
  }
  if (gap < 1.12 || cut < 1) return null; // ritmos parecidos: não é um treino de tiros
  const workSet = new Set(sorted.slice(0, cut + 1).map(x => x.i));
  const work = laps.map((_, i) => workSet.has(i));
  const workPaces = sorted.slice(0, cut + 1).map(x => x.p);

  let mode: LapTargets['mode'] = 'pace', fast: number, slow: number;
  if (!hilly && target) { fast = target.fast * 0.97; slow = target.slow * 1.03; }
  else {
    mode = 'consistency';
    const ps = [...workPaces].sort((a, b) => a - b);
    const med = ps[Math.floor(ps.length / 2)];
    fast = med * 0.95; slow = med * 1.05;
  }
  const status = laps.map((l, i) => {
    if (!work[i]) return null;
    const p = splitPace(l);
    return p < fast ? 'fast' : p > slow ? 'slow' : 'ok';
  });
  return { mode, fast, slow, work, status, okCount: status.filter(x => x === 'ok').length, workCount: workSet.size };
}
