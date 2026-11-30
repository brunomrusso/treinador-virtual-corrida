import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { addDays, currentWeek, DAY_LONG, parseDate, weekday, weekDoneKm, weekPlannedKm } from '@tvc/engine';
import { PlanHeader } from '../../src/components/PlanHeader';
import { TerrainPicker } from '../../src/components/TerrainPicker';
import { RestRow, SessionRow, statusOf } from '../../src/components/SessionRow';
import { Btn, Card, H, Notice, P, Row, Screen, Tag } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { brand, useColors } from '../../src/theme';

const fmtDate = (s: string) => `${DAY_LONG[weekday(s)]}, ${parseDate(s).getDate()}/${String(parseDate(s).getMonth() + 1).padStart(2, '0')}`;

export default function Today() {
  const { plan, today, setStatus, setTerrain, recovered } = usePlan();
  const c = useColors();
  if (!plan) return null;
  const all = plan.weeks.flatMap(w => w.sessions);
  const todayS = all.find(s => s.date === today);
  const next = todayS ?? all.filter(s => s.date >= today && s.status === 'pending').sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const cw = currentWeek(plan, today);
  const inj = plan.injury && plan.injury.returnDate > today ? plan.injury : null;

  return (
    <Screen header={<PlanHeader plan={plan} today={today} />}>
      {inj ? (
        <Notice tone="injury">
          <P small><Text style={{ fontWeight: '700' }}>Pausa por lesão até {fmtDate(inj.returnDate)}.</Text> Priorize a recuperação; mobilidade e fortalecimento só se não doer. Se a dor persistir ou piorar, procure um médico ou fisioterapeuta.</P>
          <Btn label="Já estou bem para voltar" kind="ghost" onPress={recovered} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
        </Notice>
      ) : null}

      {!todayS && next ? <P muted style={{ marginTop: 14 }}>Hoje é dia de descanso.</P> : null}
      {next ? (
        <Card style={{ padding: 0, overflow: 'hidden', marginTop: todayS ? 16 : 8 }}>
          <Row style={{ padding: 18, paddingBottom: 8, justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
            <View style={{ flex: 1 }}>
              <Tag type={next.type} />
              <View style={{ marginTop: 8 }}><H size={26}>{next.title}</H></View>
              <P muted small>{next.date === today ? 'Hoje' : `Próximo: ${fmtDate(next.date)}`}{next.dplus ? ` · ${next.dplus} m D+` : ''}</P>
            </View>
            <Text style={{ color: c.accentText, fontSize: 56, fontWeight: '800' }}>{next.km}<Text style={{ fontSize: 20, color: c.muted }}> km</Text></Text>
          </Row>
          <View style={{ paddingHorizontal: 18, marginTop: -8, marginBottom: 8 }}>
            <TerrainPicker session={next} onChange={t => setTerrain(next.id, t)} />
          </View>
          <View style={{ paddingHorizontal: 18 }}>
            {next.steps.map((st, i) => <P key={i} style={{ marginVertical: 3 }}>{i + 1}. {st}</P>)}
          </View>
          <Row style={{ padding: 18 }}>
            {statusOf(next, today) === 'done'
              ? <Text style={{ color: brand.ok, fontWeight: '700', fontSize: 16 }}>Treino feito ✓</Text>
              : <>
                <Btn label="Marcar como feito" kind="primary" onPress={() => setStatus(next.id, 'done')} />
                <Btn label="Opções" onPress={() => router.push(`/session/${encodeURIComponent(next.id)}`)} />
              </>}
          </Row>
        </Card>
      ) : <Card><H>Sem treinos pendentes</H></Card>}

      {cw ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H>Esta semana</H>
            <H size={20}>{round(weekDoneKm(cw))} / {round(weekPlannedKm(cw))} km</H>
          </Row>
          <View style={{ height: 10, borderRadius: 99, backgroundColor: c.line, overflow: 'hidden', marginVertical: 10 }}>
            <View style={{ height: '100%', width: `${Math.min(100, (weekDoneKm(cw) / Math.max(1, weekPlannedKm(cw))) * 100)}%`, backgroundColor: brand.ok }} />
          </View>
          {[0, 1, 2, 3, 4, 5, 6].map(i => {
            const date = addDays(cw.start, i);
            const ss = cw.sessions.filter(s => s.date === date);
            return ss.length ? ss.map(s => <SessionRow key={s.id} s={s} today={today} />) : <RestRow key={date} date={date} today={today} />;
          })}
        </Card>
      ) : null}

      {plan.log.length ? (
        <Card>
          <H>Ajustes do treinador</H>
          {plan.log.slice(0, 3).map((l, i) => (
            <View key={i} style={{ marginTop: 10 }}>
              <P muted small>{fmtDate(l.date)}</P>
              <P>{l.text}</P>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const round = (v: number) => Math.round(v * 10) / 10;
