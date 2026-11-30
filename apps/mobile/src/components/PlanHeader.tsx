import { athleteModel, currentWeek, diffDays, PHASES, type PlanState } from '@tvc/engine';
import { Band } from './ui';

export function PlanHeader({ plan, today }: { plan: PlanState; today: string }) {
  const m = athleteModel(plan.profile);
  const left = diffDays(today, plan.profile.raceDate);
  const cw = currentWeek(plan, today);
  const total = plan.weeks[plan.weeks.length - 1].i + 1;
  return (
    <Band
      trail={m.trail}
      kicker={`${plan.profile.raceName || (m.trail ? 'Prova de trail' : 'Prova-alvo')} · ${m.raceKm} km${m.dplus ? ` · ${m.dplus} m D+` : ''}`}
      title={left > 0 ? `Faltam ${left} dias` : left === 0 ? 'É hoje!' : 'Prova concluída'}
      sub={cw ? `Semana ${cw.i + 1} de ${total} · fase ${PHASES[cw.phase]}${cw.recovery ? ' (recuperação)' : ''}` : undefined}
    />
  );
}
