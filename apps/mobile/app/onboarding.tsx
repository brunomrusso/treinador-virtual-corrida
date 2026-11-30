import { useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import {
  addDays, athleteModel, fmtPace, fmtTime, parseTime, planWarnings, suggestLevel, toISO, DAY_LONG,
  type AthleteProfile, type Level,
} from '@tvc/engine';
import { brToISO, isoToBR, RoutineFields, routineError } from '../src/components/RoutineFields';
import { Band, Btn, Card, Chips, Field, FieldRow, Label, Notice, P, Row, Screen } from '../src/components/ui';
import { usePlan } from '../src/state/PlanContext';
import { useColors } from '../src/theme';

const LEVELS: [Level, string][] = [['ini', 'Iniciante'], ['int', 'Intermediário'], ['adv', 'Avançado']];
const STEPS = ['Seu histórico', 'Sua prova', 'Sua rotina', 'Revisão'];

export default function Onboarding() {
  const { create, today } = usePlan();
  const c = useColors();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    years: '', weeklyKm: '', longestKm: '', returning: false, pastWeeklyKm: '', monthsOff: '', longestEverKm: '', recentDist: 10, recentTime: '', recentInjury: false, level: 'int' as Level,
    mode: 'road' as 'road' | 'trail', goalDist: 21.1, trailKm: '', trailDplus: '', raceName: '',
    raceDateBR: isoToBR(addDays(toISO(new Date()), 112)), goalTime: '',
    daysPerWeek: 4, availDays: [1, 3, 5, 6], longDay: 6, release: 'weekly' as 'weekly' | 'monthly',
    trailDays: [5, 6] as number[], treadmill: false,
  });
  const up = (patch: Partial<typeof f>) => setF(prev => ({ ...prev, ...patch }));
  const raceDate = brToISO(f.raceDateBR);

  const profile = useMemo<AthleteProfile | null>(() => raceDate ? ({
    level: f.level, years: num(f.years), weeklyKm: num(f.weeklyKm), longestKm: num(f.longestKm), longestEverKm: num(f.longestEverKm),
    ...(f.returning ? { pastWeeklyKm: num(f.pastWeeklyKm), monthsOff: num(f.monthsOff) } : {}),
    recentDist: f.recentTime ? f.recentDist : undefined, recentTime: f.recentTime || undefined, recentInjury: f.recentInjury,
    mode: f.mode, goalDist: f.mode === 'road' ? f.goalDist : undefined, trailKm: num(f.trailKm), trailDplus: num(f.trailDplus),
    raceName: f.raceName.trim() || undefined, raceDate, goalTime: f.goalTime || undefined,
    daysPerWeek: f.daysPerWeek, availDays: f.availDays, longDay: f.longDay, release: f.release,
    ...(f.mode === 'trail' ? { trailDays: f.trailDays.filter(d => f.availDays.includes(d)), treadmill: f.treadmill } : {}),
  }) : null, [f, raceDate]);

  const error = (() => {
    if (step === 0 && f.recentTime && !parseTime(f.recentTime)) return 'Tempo da prova recente no formato mm:ss ou h:mm:ss.';
    if (step === 0 && f.returning && !(Number(f.pastWeeklyKm) > 0)) return 'Informe quantos km por semana você corria antes da pausa.';
    if (step === 1) {
      if (f.mode === 'trail' && !(Number(f.trailKm) > 0)) return 'Informe a distância da prova de trail.';
      if (!raceDate) return 'Data da prova no formato DD/MM/AAAA.';
      if (raceDate < addDays(today, 14)) return 'A prova precisa estar a pelo menos 2 semanas.';
      if (f.goalTime && !parseTime(f.goalTime)) return 'Tempo-alvo no formato h:mm:ss ou mm:ss.';
    }
    if (step === 2) return routineError(f);
    return '';
  })();

  async function next() {
    if (error) return;
    if (step < 3) return setStep(step + 1);
    if (!profile) return;
    setBusy(true);
    try { await create(profile); } finally { setBusy(false); }
  }

  const suggested = suggestLevel({ weeklyKm: num(f.weeklyKm), years: num(f.years), pastWeeklyKm: f.returning ? num(f.pastWeeklyKm) : undefined });
  return (
    <Screen header={<Band trail={f.mode === 'trail'} kicker={`Passo ${step + 1} de 4`} title={STEPS[step]} />}>
      <Card>
        {step === 0 && <>
          <Field label="Há quanto tempo corre? (anos)" value={f.years} onChangeText={v => up({ years: v })} keyboardType="decimal-pad" placeholder="ex.: 2" />
          <FieldRow>
            <Field label="Km por semana" value={f.weeklyKm} onChangeText={v => up({ weeklyKm: v })} keyboardType="decimal-pad" placeholder="ex.: 25" />
            <Field label="Maior treino do mês (km)" value={f.longestKm} onChangeText={v => up({ longestKm: v })} keyboardType="decimal-pad" placeholder="ex.: 12" />
          </FieldRow>
          <P muted small style={{ marginTop: 6 }}>Km por semana: média das últimas 4 semanas (0 se está parado ou começando).</P>
          <Field label="Maior distância que já completou (km)" value={f.longestEverKm} onChangeText={v => up({ longestEverKm: v })} keyboardType="decimal-pad" placeholder="ex.: 42" hint="Treino ou prova, em qualquer época." />
          <Row style={{ marginTop: 16, justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <P style={{ flex: 1 }}>Estou voltando de uma pausa (corria bem mais do que agora)</P>
            <Switch value={f.returning} onValueChange={v => up({ returning: v })} />
          </Row>
          {f.returning ? (
            <FieldRow>
              <Field label="Km por semana antes da pausa" value={f.pastWeeklyKm} onChangeText={v => up({ pastWeeklyKm: v })} keyboardType="decimal-pad" placeholder="ex.: 50" />
              <Field label="Meses parado" value={f.monthsOff} onChangeText={v => up({ monthsOff: v })} keyboardType="number-pad" placeholder="ex.: 3" />
            </FieldRow>
          ) : null}
          <Label>Prova ou teste recente (opcional, define seus ritmos)</Label>
          <Chips options={[[5, '5 km'], [10, '10 km'], [21.1, '21 km'], [42.2, '42 km']]} value={f.recentDist} onChange={v => up({ recentDist: v })} />
          <Field label="Tempo" value={f.recentTime} onChangeText={v => up({ recentTime: v })} placeholder="ex.: 52:30" />
          <Row style={{ marginTop: 16, justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <P style={{ flex: 1 }}>Tive lesão nos últimos 6 meses</P>
            <Switch value={f.recentInjury} onValueChange={v => up({ recentInjury: v })} />
          </Row>
          <Label>Nível</Label>
          <Chips options={LEVELS} value={f.level} onChange={v => up({ level: v })} />
          <P muted small style={{ marginTop: 6 }}>Pelo seu histórico, sugerimos: {LEVELS.find(l => l[0] === suggested)![1].toLowerCase()}.</P>
        </>}

        {step === 1 && <>
          <Label>Modalidade</Label>
          <Chips options={[['road', 'Rua'], ['trail', 'Trail']]} value={f.mode} onChange={v => up({ mode: v })} />
          {f.mode === 'road' ? <>
            <Label>Distância-alvo</Label>
            <Chips options={[[5, '5 km'], [10, '10 km'], [21.1, '21 km'], [42.2, '42 km']]} value={f.goalDist} onChange={v => up({ goalDist: v })} />
          </> : <>
            <FieldRow>
              <Field label="Distância (km)" value={f.trailKm} onChangeText={v => up({ trailKm: v })} keyboardType="decimal-pad" placeholder="ex.: 25" />
              <Field label="Altimetria D+ (m)" value={f.trailDplus} onChangeText={v => up({ trailDplus: v })} keyboardType="number-pad" placeholder="ex.: 1200" />
            </FieldRow>
            <P muted small style={{ marginTop: 6 }}>A altimetria vira "km-esforço": cada 100 m de subida conta como 1 km a mais.</P>
          </>}
          <Field label="Nome da prova" value={f.raceName} onChangeText={v => up({ raceName: v })} placeholder="ex.: Meia de São Paulo" />
          <FieldRow>
            <Field label="Data da prova" value={f.raceDateBR} onChangeText={v => up({ raceDateBR: v })} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation" />
            <Field label="Tempo-alvo" value={f.goalTime} onChangeText={v => up({ goalTime: v })} placeholder="opcional, ex.: 6:30:00" />
          </FieldRow>
        </>}

        {step === 2 && <RoutineFields value={f} trail={f.mode === 'trail'} onChange={v => up({ ...v, trailDays: v.trailDays ?? f.trailDays, treadmill: !!v.treadmill })} />}

        {step === 3 && profile && <Review profile={profile} today={today} />}

        {error ? <P small style={{ color: c.accentText, marginTop: 12 }}>{error}</P> : null}
        <Row style={{ justifyContent: 'space-between', marginTop: 20 }}>
          {step > 0 ? <Btn label="Voltar" kind="ghost" onPress={() => setStep(step - 1)} /> : <View />}
          <Btn label={step === 3 ? (busy ? 'Gerando…' : 'Gerar meu plano') : 'Continuar'} kind="primary" onPress={next} disabled={!!error || busy} />
        </Row>
      </Card>
    </Screen>
  );
}

function Review({ profile, today }: { profile: AthleteProfile; today: string }) {
  const m = athleteModel(profile);
  const rows: [string, string][] = [
    ['Objetivo', profile.mode === 'trail' ? `${profile.trailKm} km trail · ${profile.trailDplus || 0} m D+` : `${profile.goalDist} km rua`],
    ['Data', profile.raceDate.split('-').reverse().join('/')],
    ['Previsão hoje', fmtTime(m.predicted)],
    ['Ritmo leve', `${fmtPace(m.paces.E[0])}–${fmtPace(m.paces.E[1])}/km`],
    ['Ritmo de limiar', `${fmtPace(m.paces.T)}/km`],
    ['Treinos', `${profile.daysPerWeek}× por semana · longão ${DAY_LONG[profile.longDay]}`],
  ];
  return <>
    {rows.map(([k, v]) => <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 8, flexWrap: 'nowrap' }}><P muted>{k}</P><P style={{ fontWeight: '600', textAlign: 'right', flexShrink: 1 }}>{v}</P></Row>)}
    {planWarnings(profile, m, today).map(w => <Notice key={w}>{w}</Notice>)}
  </>;
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));
