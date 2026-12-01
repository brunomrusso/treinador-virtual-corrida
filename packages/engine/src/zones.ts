import type { AthleteProfile, Guide, Session, TestKind, ZoneSettings } from './types.ts';
import { athleteModel, type AthleteModel } from './model.ts';
import { fmtPace } from './pace.ts';

export type ZoneNumber = 1 | 2 | 3 | 4 | 5;
export const ZONE_NAMES = ['Recuperação', 'Leve', 'Moderado', 'Limiar', 'Forte'] as const;
export const ZONE_RPE = ['1–2', '3–4', '5–6', '7–8', '9–10'] as const;

export interface HrZone { zone: ZoneNumber; name: string; min: number; max: number }
export interface PaceZone { zone: ZoneNumber; name: string; fast: number; slow: number }

const build = (b: number[]): HrZone[] =>
  [1, 2, 3, 4, 5].map(z => ({ zone: z as ZoneNumber, name: ZONE_NAMES[z - 1], min: Math.round(b[z - 1]) + (z > 1 ? 1 : 0), max: Math.round(b[z]) }));

/**
 * Zonas de FC (bpm). Fonte, da mais precisa para a menos:
 * - exame: 1º limiar = teto da Z2; 2º limiar = teto da Z4
 * - teste de 30 min: FC de limiar (Friel: 85/90/95/100% da FC de limiar)
 * - estimativa: reserva de FC (Karvonen) se houver FC de repouso; senão % da FC máxima
 */
export function hrZones(z?: ZoneSettings): HrZone[] | null {
  if (!z?.hrSource) return null;
  const max = Number(z.maxHr) || 0;
  if (z.hrSource === 'lab') {
    const v1 = Number(z.vt1Hr), v2 = Number(z.vt2Hr);
    if (!(v1 > 80 && v2 > v1)) return null;
    return build([v1 * 0.8, v1 * 0.93, v1, v2 * 0.96, v2, Math.max(max, v2 + 12)]);
  }
  if (z.hrSource === 'field') {
    const l = Number(z.lthr);
    if (!(l > 100)) return null;
    return build([l * 0.75, l * 0.85, l * 0.9, l * 0.95, l, Math.max(max, l * 1.06)]);
  }
  if (!(max > 120)) return null;
  const rest = Number(z.restHr);
  if (rest > 30 && rest < max) { const r = max - rest; return build([0.5, 0.6, 0.7, 0.8, 0.9, 1].map(f => rest + f * r)); }
  return build([0.6, 0.7, 0.8, 0.87, 0.93, 1].map(f => f * max));
}

/** Zonas de ritmo (min/km) a partir dos ritmos do atleta (VDOT ou limiares do exame). */
export function paceZones(m: AthleteModel): PaceZone[] {
  const { E, T, I, R } = m.paces;
  const ranges: [number, number][] = [[E[1], E[1] * 1.12], [E[0], E[1]], [T * 1.04, E[0]], [T * 0.98, T * 1.03], [R, I * 1.02]];
  return ranges.map(([fast, slow], i) => ({ zone: (i + 1) as ZoneNumber, name: ZONE_NAMES[i], fast, slow }));
}

const SKIP = /^(Total|Opcional|Tempo estimado|Treine|Trabalhe|Leve gel|Mantenha|Busque|Use no mínimo|Ritmo de conversa|Nada de novo|Largue|Esteira cansa|A distância|Se tiver|Se puder|Em trilha|Na esteira|Na rua|Blocos de|Esforço por percepção|≈)/;

/** Zona de cada passo do treino (null = passo informativo). */
export function stepZones(p: AthleteProfile, s: Session): (ZoneNumber | null)[] {
  const m = athleteModel(p), pc = m.paces;
  const has = (step: string, pace: number) => step.includes(fmtPace(pace));
  const raceZone: ZoneNumber = m.trail ? 3 : m.ref <= 5 ? 5 : m.ref >= 42.2 ? 3 : 4;
  return s.steps.map((step): ZoneNumber | null => {
    if (SKIP.test(step)) return null;
    if (s.type === 'race') return step === s.steps[0] ? raceZone : null;
    if (/^Desaquecimento/.test(step)) return 1;
    if (s.test && /máximo/.test(step)) return s.test === '30min' ? 4 : 5;
    if (/^Aquecimento/.test(step)) return 2;
    if (has(step, pc.R) || has(step, pc.I) || /RPE 8|subida forte|forte \(RPE|9–10/.test(step)) return 5;
    if (has(step, pc.T) || /limiar|RPE 7/i.test(step)) return 4;
    if (has(step, pc.P) || /ritmo de prova/.test(step)) return raceZone;
    if (has(step, pc.M) || /moderado/.test(step)) return 3;
    if (/forte/.test(step)) return 4;
    if (/km|trote|caminhada|leve|RPE [34]/.test(step)) return 2;
    return null;
  });
}

/** Tiros curtos (≤ 3 min ou ≤ 1.000 m): a FC não dá tempo de responder, então o guia é ritmo ou esforço. */
export function isShortInterval(step: string): boolean {
  const m = step.match(/\d+\s*×\s*(\d+(?:[.,]\d+)?)\s*(s|'|m\b|km)/);
  if (!m) return false;
  const v = Number(m[1].replace(',', '.'));
  return m[2] === 's' ? true : m[2] === "'" ? v <= 3 : m[2] === 'm' ? v <= 1000 : false;
}

/** Texto do alvo de um passo conforme o guia do atleta, ex.: "Z2 · 135–148 bpm", "Z4 · 4:45/km", "Z5 · esforço 9–10". */
export function targetLabel(p: AthleteProfile, zone: ZoneNumber, step: string): string {
  const guide: Guide = p.zones?.guide ?? (p.mode === 'trail' ? 'rpe' : 'pace');
  const tag = `Z${zone}`;
  const hr = hrZones(p.zones)?.[zone - 1];
  const pz = paceZones(athleteModel(p))[zone - 1];
  const pace = zone === 2 || zone === 1 ? `${fmtPace(pz.fast)}–${fmtPace(pz.slow)}/km` : `${fmtPace((pz.fast + pz.slow) / 2)}/km`;
  if (guide === 'hr' && hr && !isShortInterval(step)) return `${tag} · ${hr.min}–${hr.max} bpm`;
  if (guide === 'hr' && hr) return `${tag} · pelo ritmo (${pace}) — a FC demora a subir em tiros curtos`;
  if (guide === 'rpe' || (p.mode === 'trail' && guide !== 'hr')) return `${tag} · esforço ${ZONE_RPE[zone - 1]}${hr ? ` · ${hr.min}–${hr.max} bpm` : ''}`;
  return `${tag} · ${pace}${hr ? ` · ${hr.min}–${hr.max} bpm` : ''}`;
}

/** FC média de um treino leve acima da Z2 → o leve virou moderado. */
export function hrCheck(p: AthleteProfile, s: Session): string | null {
  if (!s.realAvgHr || (s.type !== 'easy' && s.type !== 'long')) return null;
  const z2 = hrZones(p.zones)?.[1];
  if (!z2 || s.realAvgHr <= z2.max + 3) return null;
  return `Sua FC média (${s.realAvgHr} bpm) ficou acima da Z2 (até ${z2.max} bpm): esse treino leve virou moderado. Diminua o ritmo, caminhe nas subidas e deixe a força para os treinos de qualidade.`;
}

/** Teste indicado para o atleta: 3 km para iniciantes e provas curtas; 30 min (calibra ritmo e FC) para o resto. */
export function testKindFor(p: AthleteProfile): TestKind {
  const m = athleteModel(p);
  return p.level === 'ini' || (!m.trail && m.ref <= 10) ? '3k' : '30min';
}

/** Faixa de ritmo (min/km) da parte forte de um treino de qualidade, para comparar com as voltas do relógio. */
export function hardPaceRange(p: AthleteProfile, s: Session): { fast: number; slow: number } | null {
  const zs = stepZones(p, s).filter((z): z is ZoneNumber => z != null && z >= 3);
  if (!zs.length) return null;
  const pz = paceZones(athleteModel(p))[Math.max(...zs) - 1];
  return { fast: Math.min(pz.fast, pz.slow), slow: Math.max(pz.fast, pz.slow) };
}
