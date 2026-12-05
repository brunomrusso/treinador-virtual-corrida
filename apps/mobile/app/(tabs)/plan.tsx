import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addDays, athleteModel, goalLabel, otherActivities, currentWeek, fmtShort, isReleased, PHASES, planStats, releaseDate, weekPlannedKm } from '@tvc/engine';
import { VolumeBars } from '../../src/components/Charts';
import { Icon } from '../../src/components/Icon';
import { SessionRow } from '../../src/components/SessionRow';
import { OtherActivities } from '../../src/components/OtherActivities';
import { Card, Display, Notice, Row, Screen, Stat, T, PageHeader } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { c, f, n1 } from '../../src/theme';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export default function PlanScreen() {
  const { plan, today, others } = usePlan();
  const cw = plan ? currentWeek(plan, today) : undefined;
  const [open, setOpen] = useState<number | null>(cw?.i ?? null);
  if (!plan) return null;
  const m = athleteModel(plan.profile);
  const stats = planStats(plan, today);
  const [y, mo, d] = plan.profile.raceDate.split('-').map(Number);
  const phaseWeeks = [0, 1, 2, 3].map(p => plan.weeks.filter(w => w.phase === p).length);
  const peak = Math.max(...plan.weeks.map(w => w.target));
  // Só a próxima semana bloqueada explica a regra de liberação; as outras mostram a data
  const firstLocked = plan.weeks.find(w => !isReleased(plan, w, today))?.i ?? null;
  const weekDplus = (w: (typeof plan.weeks)[number]) => w.sessions.reduce((a, s) => a + (s.type === 'race' ? 0 : s.dplus || 0), 0);

  return (
    <Screen>
      <PageHeader title="Plano" subtitle={
        plan.profile.goal === 'maintain' ? `Manter o condicionamento · ~${plan.profile.maintainKm ?? Math.round(m.startVolume)} km/semana`
        : plan.profile.goal === 'start' ? `Começar a correr · desafio de 5 km em ${d} de ${MONTHS[mo - 1]}`
        : plan.profile.goal === 'improve' ? `${goalLabel(plan.profile)} · tomada de tempo em ${d} de ${MONTHS[mo - 1]} de ${y}`
        : `${plan.profile.raceName || (m.trail ? 'Prova de trail' : 'Prova-alvo')} · ${d} de ${MONTHS[mo - 1]} de ${y} · ${m.trail ? `${m.raceKm} km · ${m.dplus.toLocaleString('pt-BR')} m D+` : `${m.raceKm} km`}`} />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted size={13}>Volume por semana</T>
          <T muted size={13}>pico <Text style={{ fontFamily: f.display, color: c.ink }}>{peak} km</Text></T>
        </Row>
        <VolumeBars weeks={plan.weeks} currentIndex={cw?.i ?? null} released={i => isReleased(plan, plan.weeks.find(w => w.i === i)!, today)} onPress={setOpen} />
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {PHASES.map((p, i) => phaseWeeks[i] ? (
            <View key={p} style={{ flex: phaseWeeks[i], gap: 5 }}>
              <View style={{ height: 4, borderRadius: 4, backgroundColor: cw?.phase === i ? c.accent : i === 3 ? c.line : '#3A4350' }} />
              <Text numberOfLines={1} style={{ fontSize: 11, fontFamily: cw?.phase === i ? f.semi : f.body, color: cw?.phase === i ? c.ink : c.muted }}>{i === 3 && phaseWeeks[i] < 4 ? 'Polim.' : p}</Text>
            </View>
          ) : null)}
        </View>
      </Card>

      <Row>
        <Stat label="Maior longão" value={`${n1(stats.longestKm)} km`} />
        <Stat label="Feito no ciclo" value={`${stats.doneKm} km`} />
        <Stat label="Aderência" value={stats.adherence == null ? '—' : `${stats.adherence}%`} />
      </Row>

      {plan.warnings.map(w => <Notice key={w} tone={/Retomada/.test(w) ? 'info' : 'warn'}>{w}</Notice>)}

      {plan.weeks.map(w => {
        const released = isReleased(plan, w, today);
        const isCur = cw?.i === w.i;
        const isOpen = open === w.i;
        if (!released) return (
          <View key={w.i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, borderRadius: 20 }}>
            <Icon name="lock" size={18} color={c.muted} />
            <View style={{ flex: 1 }}>
              <T weight="semi" size={14}>Semana {w.i + 1} · {PHASES[w.phase]}</T>
              <T muted size={12}>{w.i === firstLocked
                ? `Libera domingo (${fmtShort(addDays(releaseDate(plan, w), -1))}) às 19h, ou assim que você concluir o último treino da semana`
                : `Libera em ${fmtShort(addDays(releaseDate(plan, w), -1))}`}</T>
            </View>
            <T muted size={13}>{w.target} km</T>
          </View>
        );
        return (
          <Card key={w.i} highlight={isCur} style={{ paddingVertical: 12, gap: 4 }}>
            <Pressable accessibilityRole="button" onPress={() => setOpen(isOpen ? null : w.i)} style={{ minHeight: 40, justifyContent: 'center' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Display size={16}>Semana {w.i + 1}{isCur ? ' · esta semana' : ''}</Display>
                  <T muted size={12}>{fmtShort(w.start)} · {PHASES[w.phase]}{w.recovery ? ' · recuperação' : ''}{w.paused ? ' · pausa' : ''}</T>
                </View>
                <T muted size={13}>{n1(weekPlannedKm(w))} km{m.trail && weekDplus(w) ? ` · ${weekDplus(w).toLocaleString('pt-BR')} m` : ''}</T>
              </Row>
            </Pressable>
            {isOpen ? (w.sessions.length ? w.sessions.map(s => <SessionRow key={s.id} s={s} today={today} />) : <T muted size={13}>Sem treinos nesta semana.</T>) : null}
            {isOpen && otherActivities(others, w.start, addDays(w.start, 6)).length ? (
              <View style={{ gap: 2, marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.lineSoft }}>
                <T muted size={12}>Outros treinos</T>
                <OtherActivities acts={otherActivities(others, w.start, addDays(w.start, 6))} compact />
              </View>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
