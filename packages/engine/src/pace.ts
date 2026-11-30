// Fórmulas VDOT de Jack Daniels & Jimmy Gilbert.

/** VDOT a partir de uma prova: distância (km) e tempo (min). */
export function vdotFrom(km: number, min: number): number {
  const v = (km * 1000) / min; // m/min
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * min) + 0.2989558 * Math.exp(-0.1932605 * min);
  return vo2 / pct;
}

/** Velocidade (m/min) correspondente a um VO2. */
export function velocityFromVO2(vo2: number): number {
  const a = 0.000104, b = 0.182258, c = -(vo2 + 4.6);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

/** Ritmo (min/km) a uma fração do VDOT. */
export const paceAt = (vdot: number, fraction: number) => 1000 / velocityFromVO2(vdot * fraction);

/** Tempo previsto (min) para a distância, dado o VDOT. */
export function predictTime(vdot: number, km: number): number {
  let lo = km * 2, hi = km * 20;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFrom(km, mid) > vdot) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** "52:30" ou "1:55:00" → minutos. */
export function parseTime(s?: string | null): number | null {
  if (!s) return null;
  const p = String(s).trim().split(':').map(Number);
  if (p.some(n => Number.isNaN(n))) return null;
  if (p.length === 3) return p[0] * 60 + p[1] + p[2] / 60;
  if (p.length === 2) return p[0] + p[1] / 60;
  return null;
}

export function fmtPace(min: number): string {
  if (!min || !Number.isFinite(min)) return '—';
  let m = Math.floor(min), s = Math.round((min - m) * 60);
  if (s === 60) { m++; s = 0; }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function fmtTime(min: number): string {
  const t = Math.round(min * 60), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
}
