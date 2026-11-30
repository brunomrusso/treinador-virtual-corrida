import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { athleteModel, currentWeek, fmtShort, isReleased, PHASES, releaseDate } from '@tvc/engine';
import { PlanHeader } from '../../src/components/PlanHeader';
import { SessionRow } from '../../src/components/SessionRow';
import { Card, H, Notice, P, Row, Screen } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { brand, useColors } from '../../src/theme';

export default function PlanScreen() {
  const { plan, today } = usePlan();
  const c = useColors();
  const cw = plan ? currentWeek(plan, today) : undefined;
  const [open, setOpen] = useState<number | null>(cw?.i ?? null);
  if (!plan) return null;
  const m = athleteModel(plan.profile);
  const colors = m.trail ? brand.trailPhases : brand.phases;
  const max = Math.max(1, ...plan.weeks.map(w => w.target));
  const nextLocked = plan.weeks.find(w => !isReleased(plan, w, today));

  return (
    <Screen header={<PlanHeader plan={plan} today={today} />}>
      <Card>
        <H>Seu ciclo</H>
        <P muted small>Volume semanal planejado (km). Semanas apagadas ainda não foram liberadas.</P>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 150, marginTop: 14 }}>
          {plan.weeks.map(w => (
            <Pressable key={w.i} accessibilityLabel={`Semana ${w.i + 1}: ${w.target} km`} onPress={() => setOpen(w.i)}
              style={{ flex: 1, height: `${Math.max(3, (w.target / max) * 100)}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors[w.phase],
                opacity: isReleased(plan, w, today) ? 1 : 0.4, borderWidth: cw?.i === w.i ? 2 : 0, borderColor: c.ink }} />
          ))}
        </View>
        <Row style={{ marginTop: 10, gap: 14 }}>
          {PHASES.map((p, i) => <Row key={p} style={{ gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colors[i] }} /><P small>{p}</P></Row>)}
        </Row>
        {nextLocked ? <P small style={{ marginTop: 12 }}>Próxima liberação: <Text style={{ fontWeight: '700' }}>{fmtShort(releaseDate(plan, nextLocked))}</Text> ({plan.profile.release === 'monthly' ? 'bloco mensal' : 'semanal'}).</P> : null}
        {plan.warnings.map(w => <Notice key={w}>{w}</Notice>)}
      </Card>

      <Card>
        {plan.weeks.map(w => {
          const released = isReleased(plan, w, today);
          const isOpen = open === w.i;
          return (
            <View key={w.i} style={{ borderTopWidth: w.i === plan.weeks[0].i ? 0 : 1, borderTopColor: c.line, paddingVertical: 6 }}>
              <Pressable accessibilityRole="button" onPress={() => setOpen(isOpen ? null : w.i)} style={{ minHeight: 48, justifyContent: 'center' }}>
                <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16 }}>Semana {w.i + 1}</Text>
                    <P muted small>{fmtShort(w.start)} · {PHASES[w.phase]}{w.recovery ? ' · recuperação' : ''}{w.paused ? ' · pausa' : ''}</P>
                  </View>
                  <Text style={{ color: c.ink, fontWeight: '700', fontSize: 18 }}>{w.target} km{m.trail && w.dplus ? <Text style={{ color: c.muted, fontSize: 14 }}> · {w.dplus} m</Text> : null}</Text>
                </Row>
              </Pressable>
              {isOpen ? (released
                ? (w.sessions.length ? w.sessions.map(s => <SessionRow key={s.id} s={s} today={today} />) : <P muted small>Sem treinos nesta semana.</P>)
                : <P muted small style={{ marginBottom: 8 }}>Bloqueada — libera em {fmtShort(releaseDate(plan, w))}. Os treinos são gerados com base no que você fizer até lá.</P>) : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}
