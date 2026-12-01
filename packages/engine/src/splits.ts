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

/** Ritmo médio, parcial mais rápida/lenta (índices; ignora pedaços < 300 m) e FC média ponderada pelo tempo. */
export function splitSummary(list: Split[]): SplitSummary | null {
  if (!list.length) return null;
  const km = list.reduce((a, s) => a + s.km, 0), sec = list.reduce((a, s) => a + s.sec, 0);
  const valid = list.map((s, i) => ({ i, p: splitPace(s), ok: s.km >= 0.3 })).filter(x => x.ok);
  const pool = valid.length ? valid : list.map((s, i) => ({ i, p: splitPace(s), ok: true }));
  const fastest = pool.reduce((a, b) => (b.p < a.p ? b : a)), slowest = pool.reduce((a, b) => (b.p > a.p ? b : a));
  const withHr = list.filter(s => s.hr);
  const hrSec = withHr.reduce((a, s) => a + s.sec, 0);
  return {
    avgPace: sec / 60 / Math.max(km, 0.01), fastest: fastest.i, slowest: slowest.i, minPace: fastest.p, maxPace: slowest.p,
    avgHr: hrSec ? Math.round(withHr.reduce((a, s) => a + s.hr! * s.sec, 0) / hrSec) : null,
  };
}
