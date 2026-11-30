import type { AthleteProfile, ISODate, Race, Session, Week } from './types.ts';
import { addDays, diffDays, fmtShort, weekEnd } from './dates.ts';
import { half, type AthleteModel } from './model.ts';
import { fmtPace, fmtTime, parseTime, predictTime } from './pace.ts';

/** Dias de recuperação depois da prova: ~1 dia a cada 5 km-esforço (B) ou 1–2 dias (C). */
export function recoveryDays(r: Pick<Race, 'km' | 'dplus' | 'priority'>): number {
  const eff = r.km + (r.dplus ?? 0) / 100;
  return r.priority === 'C' ? (eff >= 21 ? 2 : 1) : Math.min(10, Math.max(2, Math.round(eff / 5)));
}

const easyVersion = (s: Session, km: number, title: string, steps: string[]): Session =>
  ({ ...s, type: 'easy', hard: false, title, km: half(Math.max(3, km)), dplus: 0, steps, variants: undefined, terrain: s.terrain ? 'road' : undefined, test: null });

/**
 * Encaixa as provas B/C nas semanas geradas (altera `weeks`):
 * - a prova entra no lugar do treino do dia;
 * - B: treino forte vira leve nos 2 dias antes, longão da semana encurta; depois, dias de recuperação só leves;
 * - C: só o treino forte da véspera vira leve; o longão logo depois encurta.
 */
export function applyRaces(p: AthleteProfile, m: AthleteModel, weeks: Week[], races: Race[], from: ISODate, revision: number) {
  const sorted = [...races].filter(r => r.date >= from && r.date < p.raceDate).sort((a, b) => (a.date < b.date ? -1 : 1));
  const all = () => weeks.flatMap(w => w.sessions);
  for (const r of sorted) {
    const week = weeks.find(w => w.start <= r.date && weekEnd(w.start) >= r.date);
    if (!week) continue;
    const rec = recoveryDays(r);
    const strides = 'Inclua 4 × 20s acelerações no fim';
    for (const w of weeks) {
      w.sessions = w.sessions.filter(s => s.date !== r.date || s.status !== 'pending').map(s => {
        if (s.status !== 'pending' || s.type === 'race') return s;
        const d = diffDays(r.date, s.date); // negativo = antes da prova
        if (r.priority === 'B') {
          if (d >= -2 && d < 0 && (s.type === 'quality' || s.type === 'long')) return easyVersion(s, Math.min(s.km, 5), 'Rodagem leve pré-prova', ['Rodagem bem leve, só para soltar', strides]);
          if (d >= -6 && d < -2 && s.type === 'long') return { ...s, km: half(s.km * 0.6), title: `${s.title} (encurtado)`, steps: [`${half(s.km * 0.6)} km leve — semana de prova, sem cansar`, ...s.steps.slice(1)] };
          if (d === 1) return null;
          if (d > 1 && d <= rec) return easyVersion(s, Math.min(s.km * 0.6, 6), 'Rodagem de recuperação', [`Recuperação da prova de ${fmtShort(r.date)}: bem leve, sem relógio de ritmo`, 'Se ainda houver dor muscular, troque por caminhada ou descanso']);
        } else {
          if (d === -1 && s.type === 'quality') return easyVersion(s, Math.min(s.km, 6), 'Rodagem leve', ['Rodagem leve: amanhã tem prova-treino', strides]);
          if (d > 0 && d <= 2 && s.type === 'long') return { ...s, km: half(s.km * 0.7), title: `${s.title} (encurtado)` };
          if (d > 0 && d <= rec && s.type === 'quality') return easyVersion(s, Math.min(s.km, 6), 'Rodagem leve', ['Rodagem leve depois da prova-treino']);
        }
        return s;
      }).filter((s): s is Session => !!s);
    }
    if (all().some(s => s.date === r.date && s.type === 'race')) continue;
    const goal = parseTime(r.goalTime) ?? (r.mode === 'road' ? predictTime(m.vdot, r.km) : null);
    const steps = [
      `${r.km} km${r.dplus ? ` · ${r.dplus} m D+` : ''}${goal ? ` — ${r.goalTime ? 'meta' : 'referência'} ${fmtTime(goal)}${r.mode === 'road' ? ` (${fmtPace(goal / r.km)}/km)` : ''}` : ''}`,
      r.priority === 'B'
        ? 'Prova B: dê o seu melhor, mas sem arriscar a prova alvo. Se sentir dor, reduza.'
        : 'Prova C, de treino: forte e controlado, não no limite. Use para testar ritmo, tênis e nutrição.',
      `Depois: ${rec} ${rec === 1 ? 'dia' : 'dias'} só de treinos leves.`,
    ];
    week.sessions.push({
      id: `r${revision}-race-${r.id}`, date: r.date, type: 'race', hard: true, title: r.name || 'Prova', km: r.km, dplus: r.dplus ?? 0,
      steps, status: 'pending', raceId: r.id, ...(r.mode === 'road' ? { test: 'race' as const } : {}),
    });
    week.sessions.sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  for (const w of weeks) w.planned = half(w.sessions.reduce((a, s) => a + (s.type === 'race' ? 0 : s.km), 0));
}

/** Avisos sobre uma prova B/C em relação à prova alvo. */
export function raceWarnings(p: AthleteProfile, r: Race): string[] {
  const w: string[] = [];
  const toA = diffDays(r.date, p.raceDate);
  if (toA <= 14 && r.priority === 'B') w.push(`Faltarão só ${toA} dias para a prova alvo. Uma prova B tão perto atrapalha o polimento: considere fazê-la como C (de treino) ou escolher outra.`);
  else if (toA <= 7) w.push(`Faltarão só ${toA} dias para a prova alvo. Corra bem leve, como treino.`);
  const targetKm = p.mode === 'trail' ? Number(p.trailKm) : Number(p.goalDist);
  if (r.km > targetKm) w.push('Essa prova é mais longa que a prova alvo. Trate como treino longo, sem ir ao limite.');
  return w;
}

export const raceDayLabel = (d: ISODate, today: ISODate) => { const n = diffDays(today, d); return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n > 0 ? `em ${n} dias` : `há ${-n} dias`; };
export const weekOf = (weeks: Week[], d: ISODate) => weeks.find(w => w.start <= d && addDays(w.start, 6) >= d);
