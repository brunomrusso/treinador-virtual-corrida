import { View } from 'react-native';
import { fmtDuration, fmtPace, fmtShort, progress, type TestKind } from '@tvc/engine';
import { DoneVsPlannedBars } from '../../src/components/Charts';
import { FitnessSource } from '../../src/components/FitnessSource';
import { Card, Display, Row, Screen, StatGrid, T, PageHeader } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { c } from '../../src/theme';

const TEST_LABEL: Record<TestKind, string> = { '3k': 'Teste de 3 km', '5k': 'Teste de 5 km', '30min': 'Teste de 30 min', race: 'Prova' };

export default function ProgressScreen() {
  const { plan, today } = usePlan();
  if (!plan) return null;
  const pr = progress(plan, today);
  const trail = plan.profile.mode === 'trail';
  // Últimas semanas + as próximas (só o planejado), para o gráfico ter contexto mesmo na 1ª semana
  const past = pr.weeks.slice(-8);
  const future = plan.weeks.filter(w => w.start > today).slice(0, Math.max(3, 10 - past.length))
    .map(w => ({ i: w.i, planned: w.planned || w.target, done: 0, complete: false, current: false, paused: w.paused, future: true }));
  const shown = [...past, ...future];
  const fmtKm = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
  const cur = pr.weeks.find(w => w.current);
  const finished = pr.weeks.filter(w => w.finished && !w.paused);
  const completed = finished.filter(w => w.complete).length;

  return (
    <Screen>
      <PageHeader title="Evolução" subtitle={pr.doneCount
        ? `${pr.doneKm} km em ${pr.doneCount} ${pr.doneCount === 1 ? 'treino' : 'treinos'} desde ${fmtShort(plan.planStart)}`
        : 'Marque seus treinos como feitos (ou conecte o Strava) para acompanhar sua evolução aqui.'} />

      <Card>
        <View style={{ gap: 2 }}>
          <Display size={17}>Planejado × feito</Display>
          {cur ? <T muted size={12}>esta semana <T size={12} weight="semi" color={c.accent}>{fmtKm(cur.done)}</T> de {fmtKm(cur.planned)} km</T> : null}
        </View>
        {shown.length ? <DoneVsPlannedBars weeks={shown} /> : <T muted size={13}>Ainda não há semanas para mostrar.</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          <Legend color={c.accent} label="Esta semana" />
          <Legend color={c.easy} label="Cumprida" />
          <Legend color={c.mid} label="Abaixo do plano" />
          <Legend outline label="Planejado (próximas tracejadas)" />
        </View>
      </Card>

      <Card highlight={pr.streak >= 3}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ gap: 2, flex: 1 }}>
            <T muted size={12}>Sequência</T>
            <Display size={30}>{pr.streak} {pr.streak === 1 ? 'semana' : 'semanas'}</Display>
          </View>
          <T muted size={12}>recorde {pr.bestStreak}</T>
        </Row>
        <T muted size={13}>
          {pr.streak >= 3 ? 'Consistência é o que mais faz evoluir. Continue assim.'
            : finished.length ? `Semana cumprida = 80% dos treinos ou dos km. Você cumpriu ${completed} de ${finished.length} semanas.`
            : cur ? 'Sua primeira semana está em andamento. Semana cumprida = 80% dos treinos ou dos km planejados.'
            : 'Semana cumprida = 80% dos treinos ou dos km planejados.'}
        </T>
      </Card>

      <StatGrid items={[
        { label: 'Km feitos', value: String(pr.doneKm), unit: 'km' },
        { label: 'Tempo correndo', value: pr.doneMin ? fmtDuration(pr.doneMin) : '—' },
        ...(trail ? [{ label: 'Subida acumulada', value: pr.doneDplus.toLocaleString('pt-BR'), unit: 'm' }] : []),
        { label: 'Maior corrida', value: pr.longestRunKm ? fmtKm(pr.longestRunKm) : '—', unit: pr.longestRunKm ? 'km' : undefined },
      ]} />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Display size={17}>Limiar</Display>
          <T size={13}><T weight="semi" size={13}>{fmtPace(pr.thresholdPace)}/km</T> <T muted size={13}>hoje</T></T>
        </Row>
        <FitnessSource />
        {pr.tests.length ? pr.tests.map((t, i) => {
          const prev = pr.tests[i - 1];
          const diff = prev ? Math.round((prev.thresholdPace - t.thresholdPace) * 60) : null;
          return (
            <Row key={`${t.date}-${i}`} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft }}>
              <View style={{ flex: 1 }}>
                <T size={14}>{TEST_LABEL[t.kind]}</T>
                <T muted size={12}>{fmtShort(t.date)}{t.applied ? '' : ' · só registrado'}</T>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T weight="semi" size={14}>{fmtPace(t.thresholdPace)}/km</T>
                {diff ? <T size={12} color={diff > 0 ? c.easy : c.hard}>{diff > 0 ? `${diff}s mais rápido` : `${-diff}s mais lento`}</T> : null}
              </View>
            </Row>
          );
        }) : <T muted size={13}>Os testes de avaliação do plano (a cada ~8 semanas, nas semanas de recuperação) mostram aqui a evolução do seu ritmo de limiar.</T>}
        {pr.thresholdChangePct != null ? (
          <T muted size={13}>{pr.thresholdChangePct > 0 ? `Seu limiar melhorou ${pr.thresholdChangePct}% desde o primeiro teste.` : pr.thresholdChangePct < 0 ? 'Seu limiar está um pouco mais lento que no primeiro teste — cansaço, calor ou pausa costumam explicar.' : 'Seu limiar está igual ao do primeiro teste.'}</T>
        ) : null}
      </Card>
    </Screen>
  );
}

function Legend({ color, label, outline }: { color?: string; label: string; outline?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: outline ? 'transparent' : color, borderWidth: outline ? 1 : 0, borderColor: '#3A4350' }} />
      <T muted size={11}>{label}</T>
    </View>
  );
}
