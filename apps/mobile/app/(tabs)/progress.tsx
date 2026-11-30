import { View } from 'react-native';
import { fmtDuration, fmtPace, fmtShort, progress, type TestKind } from '@tvc/engine';
import { DoneVsPlannedBars } from '../../src/components/Charts';
import { Card, Display, Kicker, Row, Screen, StatGrid, T } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { c } from '../../src/theme';

const TEST_LABEL: Record<TestKind, string> = { '3k': 'Teste de 3 km', '5k': 'Teste de 5 km', '30min': 'Teste de 30 min', race: 'Prova' };

export default function ProgressScreen() {
  const { plan, today } = usePlan();
  if (!plan) return null;
  const pr = progress(plan, today);
  const trail = plan.profile.mode === 'trail';
  const shown = pr.weeks.slice(-16);
  const cur = pr.weeks.find(w => w.current);
  const finished = pr.weeks.filter(w => w.finished && !w.paused);
  const completed = finished.filter(w => w.complete).length;

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Kicker>Evolução</Kicker>
        <Display size={26}>{pr.doneCount ? `${pr.doneKm} km no ciclo` : 'Seu ciclo começa agora'}</Display>
        <T muted size={13}>{pr.doneCount ? `${pr.doneCount} treinos feitos desde ${fmtShort(plan.planStart)}` : 'Marque seus treinos como feitos (ou conecte o Strava) para acompanhar sua evolução aqui.'}</T>
      </View>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Display size={17}>Planejado × feito</Display>
          {cur ? <T muted size={12}>esta semana {cur.done} de {cur.planned} km</T> : null}
        </Row>
        {shown.length ? <DoneVsPlannedBars weeks={shown} /> : <T muted size={13}>Ainda não há semanas para mostrar.</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          <Legend color={c.easy} label="Semana cumprida" />
          <Legend color={c.mid} label="Abaixo do plano" />
          <Legend color={c.accent} label="Esta semana" />
          <Legend outline label="Planejado" />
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
            : 'Semana cumprida = 80% dos treinos ou dos km planejados.'}
        </T>
      </Card>

      <StatGrid items={[
        { label: 'Km feitos', value: String(pr.doneKm), unit: 'km' },
        { label: 'Tempo correndo', value: pr.doneMin ? fmtDuration(pr.doneMin) : '—' },
        ...(trail ? [{ label: 'Subida acumulada', value: pr.doneDplus.toLocaleString('pt-BR'), unit: 'm' }] : []),
        { label: 'Maior corrida', value: pr.longestRunKm ? String(pr.longestRunKm) : '—', unit: pr.longestRunKm ? 'km' : undefined },
      ]} />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Display size={17}>Limiar</Display>
          <T size={13}><T weight="semi" size={13}>{fmtPace(pr.thresholdPace)}/km</T> <T muted size={13}>hoje</T></T>
        </Row>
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
