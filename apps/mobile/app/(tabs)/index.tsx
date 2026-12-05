import { router } from 'expo-router';
import { Image, Text, View } from 'react-native';
import {
  addDays, currentWeek, DAY_LONG, fmtPace, otherActivities, diffDays, estimateMinutes, fmtDuration, kmDelta, parseDate, PHASES, stepZones, targetLabel, weekday, weekDoneKm, weekPlannedKm,
  type Session,
} from '@tvc/engine';
import { ElevationProfile, IntensityChart } from '../../src/components/Charts';
import { Icon } from '../../src/components/Icon';
import { SessionRow, statusOf, WeekStrip } from '../../src/components/SessionRow';
import { TerrainPicker } from '../../src/components/TerrainPicker';
import { InstallAppBanner } from '../../src/components/InstallApp';
import { OtherActivities, OtherActivitiesNote } from '../../src/components/OtherActivities';
import { Btn, Card, Display, Kicker, Notice, Progress, Row, Screen, Stat, T } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { c, f, n1, typeLabel } from '../../src/theme';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const longDate = (s: string) => { const d = parseDate(s); return `${DAY_LONG[weekday(s)][0].toUpperCase()}${DAY_LONG[weekday(s)].slice(1)}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };

export default function Today() {
  const { plan, today, setStatus, setTerrain, recovered, others } = usePlan();
  if (!plan) return null;
  const all = plan.weeks.flatMap(w => w.sessions);
  const todayS = all.find(s => s.date === today);
  const next = todayS ?? all.filter(s => s.date >= today && s.status === 'pending').sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const cw = currentWeek(plan, today);
  const total = plan.weeks[plan.weeks.length - 1].i + 1;
  const daysLeft = diffDays(today, plan.profile.raceDate);
  const inj = plan.injury && plan.injury.returnDate > today ? plan.injury : null;
  const otherWeek = cw ? otherActivities(others, cw.start, addDays(cw.start, 6)) : [];

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Image source={require('../../assets/brand/logo-horizontal.png')} accessibilityLabel="Runquivo" style={{ width: 178, height: 20 }} resizeMode="contain" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 11, borderRadius: 99, backgroundColor: c.raised, borderWidth: 1, borderColor: c.line }}>
          <Icon name={plan.profile.goal === 'maintain' ? 'refresh' : 'flag'} size={14} color={c.accent} strokeWidth={2.2} />
          {plan.profile.goal === 'maintain'
            ? <T size={13}>Manutenção</T>
            : <T size={13}><Text style={{ fontFamily: f.display }}>{Math.max(0, daysLeft)}</Text> dias</T>}
        </View>
      </Row>

      {cw ? <WeekStrip week={cw} today={today} /> : null}

      {inj ? (
        <Notice tone="injury">
          <T size={13} color="#E8C9CD">Pausa por lesão até {longDate(inj.returnDate).toLowerCase()}. Priorize a recuperação; se a dor persistir ou piorar, procure um médico ou fisioterapeuta.</T>
          <Btn label="Já estou bem para voltar" kind="secondary" onPress={recovered} style={{ alignSelf: 'flex-start', minHeight: 44 }} />
        </Notice>
      ) : null}

      {next ? <TodayCard s={next} isToday={next.date === today} today={today} weekLabel={cw ? `Semana ${cw.i + 1} de ${total} · ${PHASES[cw.phase]}` : ''}
        onDone={() => setStatus(next.id, 'done')} onTerrain={t => setTerrain(next.id, t)} plan={plan} />
        : <Card><Display size={22}>Sem treinos pendentes</Display><T muted>Aproveite o descanso.</T></Card>}

      <InstallAppBanner />

      {cw ? (
        <View style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Display size={17}>Esta semana</Display>
            <T muted size={13}><Text style={{ fontFamily: f.display, color: c.ink }}>{n1(weekDoneKm(cw))}</Text> / {n1(weekPlannedKm(cw))} km</T>
          </Row>
          <Progress value={weekDoneKm(cw) / Math.max(1, weekPlannedKm(cw))} />
          {cw.sessions.length ? (
            <Card style={{ paddingVertical: 8, gap: 0 }}>
              {cw.sessions.map(s => <SessionRow key={s.id} s={s} today={today} />)}
            </Card>
          ) : <T muted size={13}>Sem treinos nesta semana.</T>}
          {otherWeek.length ? (
            <View style={{ gap: 8, marginTop: 6 }}>
              <Display size={15}>Outros treinos</Display>
              <Card style={{ paddingVertical: 4, gap: 0 }}><OtherActivities acts={otherWeek} /></Card>
              <OtherActivitiesNote />
            </View>
          ) : null}
        </View>
      ) : null}

      {plan.log[0] ? (
        <View style={{ gap: 8 }}>
          <Display size={17}>Ajustes do treinador</Display>
          {plan.log.slice(0, 2).map((l, i) => <Notice key={i}>{l.text}</Notice>)}
        </View>
      ) : null}
    </Screen>
  );
}

function TodayCard({ s, isToday, today, weekLabel, onDone, onTerrain, plan }: {
  s: Session; isToday: boolean; today: string; weekLabel: string; onDone: () => void; onTerrain: (t: any) => void; plan: NonNullable<ReturnType<typeof usePlan>['plan']>;
}) {
  const done = statusOf(s, today) === 'done';
  const min = estimateMinutes(plan.profile, s);
  const realKm = Number(s.realKm ?? s.km) || 0;
  // Alvo principal do treino: o passo de maior zona (o "coração" do treino)
  const zs = stepZones(plan.profile, s);
  const top = zs.reduce<number>((best, z, i) => (z && (best < 0 || z > zs[best]!) ? i : best), -1);
  const mainTarget = top >= 0 ? targetLabel(plan.profile, zs[top]!, s.steps[top]) : null;
  return (
    <Card style={{ borderRadius: 24, padding: 18, gap: 14 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Kicker>{isToday ? (done ? 'HOJE · FEITO ✓' : 'HOJE') : `PRÓXIMO · ${DAY_LONG[weekday(s.date)].toUpperCase()}`}{done ? '' : ` · ${typeLabel[s.type].toUpperCase()}`}</Kicker>
        <T muted size={12}>{weekLabel}</T>
      </Row>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Display size={22}>{s.title}</Display>
          {mainTarget ? <T size={13} color={c.accent}>{mainTarget}</T> : null}
          {!isToday ? <T muted size={13}>Hoje é dia de descanso</T> : null}
        </View>
        <Text style={{ fontFamily: f.display, fontSize: 54, lineHeight: 56, color: c.ink, letterSpacing: -2 }}>{n1(done ? (s.realKm ?? s.km) : s.km)}<Text style={{ fontSize: 18, color: c.muted, letterSpacing: 0 }}> km</Text></Text>
      </Row>
      {s.terrain === 'trail' && s.dplus > 0 ? <ElevationProfile session={s} /> : <IntensityChart session={s} height={48} />}
      {done ? (
        <Row>
          <Stat label="Tempo" value={s.realMin ? fmtDuration(Number(s.realMin)) : '—'} />
          <Stat label="Ritmo" value={s.realMin && realKm ? `${fmtPace(Number(s.realMin) / realKm)}` : '—'} />
          <Stat label={s.realAvgHr ? 'FC média' : 'Subida'} value={s.realAvgHr ? `${s.realAvgHr}` : `${s.realDplus ?? s.dplus} m`} />
        </Row>
      ) : <Row>
        <Stat label="Tempo est." value={fmtDuration(min)} />
        {s.dplus ? <Stat label="Subida" value={`${s.dplus} m`} /> : <Stat label="Intensidade" value={s.type === 'quality' ? 'Forte' : 'Leve'} />}
        {s.terrain === 'trail' && s.dplus ? <Stat label="Km-esforço" value={n1(Math.round((s.km + s.dplus / 100) * 2) / 2)} /> : null}
      </Row>}
      {done ? <T muted size={13}>Planejado: {n1(s.km)} km{(() => { const d = kmDelta(s); return d && Math.abs(d) >= 0.3 ? ` (${d > 0 ? '+' : ''}${n1(d)} km)` : ''; })()}{s.source === 'strava' ? ' · via Strava' : ''}</T> : null}
      {done ? null : <TerrainPicker session={s} onChange={onTerrain} />}
      <Row>
        <Btn label="Ver treino" onPress={() => router.push(`/session/${encodeURIComponent(s.id)}`)} style={{ flex: 1 }} />
        {done ? <View style={{ paddingHorizontal: 16, height: 52, borderRadius: 16, borderWidth: 1, borderColor: c.accent, flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="check" size={16} color={c.accent} /><T weight="semi" color={c.accent}>Feito</T></View>
          : <Btn label="Feito" icon="check" kind="secondary" onPress={onDone} style={{ width: 112 }} />}
      </Row>
    </Card>
  );
}
