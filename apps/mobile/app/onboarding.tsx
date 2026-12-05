import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  addDays, athleteModel, cycleEnd, DAY_LONG, DEFAULT_VOLUME, fmtPace, fmtTime, goalLabel, parseTime, planWarnings, ROLLING_WEEKS, START_WEEKS, suggestLevel, toISO,
  type AthleteProfile, type Goal, type Level,
} from '@tvc/engine';
import { isoToBR, RoutineFields, routineError } from '../src/components/RoutineFields';
import { DateField } from '../src/components/DateField';
import { Btn, Card, Choice, Display, Field, FieldRow, IconBtn, Label, Notice, Row, Screen, Stat, T, Toggle } from '../src/components/ui';
import { usePlan } from '../src/state/PlanContext';
import { c } from '../src/theme';

const LEVELS: [Level, string][] = [['ini', 'Iniciante'], ['int', 'Intermediário'], ['adv', 'Avançado']];
const STEPS: [string, string][] = [
  ['Como está sua corrida hoje?', 'Isso define de onde o plano parte e quão rápido ele sobe.'],
  ['Qual é o seu objetivo?', 'Com prova marcada ou não: o plano se monta em volta do que você quer.'],
  ['Como é a sua semana?', 'Você escolhe os dias. A gente encaixa os treinos.'],
  ['Seu plano está pronto', 'Confira antes de começar. Dá para mudar tudo depois no Perfil.'],
];
const YEARS: [number, string][] = [[0.5, '< 1 ano'], [2, '1–3'], [4, '3–5'], [6, '5+ anos']];
const GOALS: [Goal, string][] = [['race', 'Tenho uma prova'], ['improve', 'Evoluir numa distância'], ['maintain', 'Manter o condicionamento'], ['start', 'Começar a correr']];
const GOAL_HINT: Record<Goal, string> = {
  race: 'O plano vai até o dia da prova, com base, construção, específico e polimento.',
  improve: 'Um ciclo de algumas semanas que termina numa tomada de tempo, para medir quanto você evoluiu.',
  maintain: 'Sem data para acabar: volume estável, treinos variados e um teste a cada ~8 semanas. Ótimo entre uma prova e outra.',
  start: `Em ${START_WEEKS} semanas, da corrida/caminhada até correr 5 km sem parar. Começa bem leve.`,
};

export default function Onboarding() {
  const { create, today } = usePlan();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    years: 2, weeklyKm: '', longestKm: '', longestEverKm: '', returning: false, pastWeeklyKm: '', monthsOff: '',
    recentDist: 10, recentTime: '', recentInjury: false, level: 'int' as Level, levelTouched: false,
    mode: 'road' as 'road' | 'trail', goalDist: 21.1, trailKm: '', trailDplus: '', raceName: '', raceCity: '', raceCountry: 'Brasil',
    raceDate: null as string | null, goalTime: '',
    goal: 'race' as Goal, weeks: 12, maintainKm: '',
    daysPerWeek: 4, availDays: [1, 3, 5, 6], longDay: 6, release: 'weekly' as 'weekly' | 'monthly',
    trailDays: [5, 6] as number[], treadmill: false,
  });
  const up = (patch: Partial<typeof f>) => setF(prev => ({ ...prev, ...patch }));
  // Data final do ciclo: a prova, a tomada de tempo, o desafio de 5 km ou o fim do horizonte de manutenção
  const raceDate = f.goal === 'race' ? f.raceDate
    : cycleEnd(today, f.goal === 'improve' ? f.weeks : f.goal === 'start' ? START_WEEKS : ROLLING_WEEKS);
  const suggested = suggestLevel({ weeklyKm: num(f.weeklyKm), years: f.years, pastWeeklyKm: f.returning ? num(f.pastWeeklyKm) : undefined });
  const level = f.goal === 'start' ? 'ini' : f.levelTouched ? f.level : suggested;

  const profile = useMemo<AthleteProfile | null>(() => raceDate ? ({
    level, years: f.years, weeklyKm: num(f.weeklyKm), longestKm: num(f.longestKm), longestEverKm: num(f.longestEverKm),
    ...(f.returning ? { pastWeeklyKm: num(f.pastWeeklyKm), monthsOff: num(f.monthsOff) } : {}),
    recentDist: f.recentTime ? f.recentDist : undefined, recentTime: f.recentTime || undefined, recentInjury: f.recentInjury,
    ...goalFields(f),
    raceDate,
    daysPerWeek: f.daysPerWeek, availDays: f.availDays, longDay: f.longDay, release: f.release,
    ...(f.mode === 'trail' ? { trailDays: f.trailDays.filter(d => f.availDays.includes(d)), treadmill: f.treadmill } : {}),
  }) : null, [f, raceDate, level]);

  const error = (() => {
    if (step === 0) {
      if (f.recentTime && !parseTime(f.recentTime)) return 'Tempo da prova recente no formato mm:ss ou h:mm:ss.';
      if (f.returning && !(Number(f.pastWeeklyKm) > 0)) return 'Informe quantos km por semana você corria antes da pausa.';
    }
    if (step === 1) {
      if (f.goal === 'maintain') return Number(f.maintainKm || f.weeklyKm) > 0 || !f.maintainKm ? '' : 'Informe quantos km por semana quer manter.';
      if (f.goal === 'start') return '';
      if (f.goal === 'race' && f.mode === 'trail' && !(Number(f.trailKm) > 0)) return 'Informe a distância da prova de trail.';
      if (f.goal === 'improve' && f.mode === 'trail' && !(Number(f.trailKm) > 0)) return 'Informe a distância.';
      if (!raceDate) return 'Escolha a data da prova.';
      if (f.goal === 'race' && raceDate < addDays(today, 14)) return 'A prova precisa estar a pelo menos 2 semanas.';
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

  const footer = (
    <View style={{ gap: 8 }}>
      {error ? <T size={13} color={c.danger}>{error}</T> : null}
      <Btn label={step === 3 ? (busy ? 'Gerando…' : 'Começar meu plano') : 'Continuar'} onPress={next} disabled={!!error || busy} style={{ minHeight: 56 }} />
    </View>
  );

  return (
    <Screen footer={footer}>
      <Row>
        {step > 0 ? <IconBtn icon="back" label="Voltar" onPress={() => setStep(step - 1)} /> : null}
        <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
          {STEPS.map((_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 4, backgroundColor: i <= step ? c.accent : c.line }} />)}
        </View>
        <T muted size={13}>{step + 1} de 4</T>
      </Row>
      <View style={{ gap: 6 }}>
        <Display size={30}>{STEPS[step][0]}</Display>
        <T muted>{STEPS[step][1]}</T>
      </View>

      {step === 0 && <View style={{ gap: 20 }}>
        <View><Label>Há quanto tempo você corre?</Label><Choice options={YEARS} value={f.years} onChange={v => up({ years: v })} columns={4} /></View>
        <FieldRow>
          <Field label="Km por semana agora" unit="km" value={f.weeklyKm} onChangeText={v => up({ weeklyKm: v })} keyboardType="decimal-pad" placeholder="0" />
          <Field label="Maior treino no último mês" unit="km" value={f.longestKm} onChangeText={v => up({ longestKm: v })} keyboardType="decimal-pad" placeholder="0" />
        </FieldRow>
        <Field label="Maior distância que já completou" unit="km" value={f.longestEverKm} onChangeText={v => up({ longestEverKm: v })} keyboardType="decimal-pad" placeholder="ex.: 42" hint="Treino ou prova, em qualquer época." />

        <Card highlight={f.returning}>
          <Row>
            <View style={{ flex: 1 }}><T weight="semi">Estou voltando de uma pausa</T><T muted size={13}>Já corria bem mais do que agora</T></View>
            <Toggle label="Voltando de uma pausa" value={f.returning} onChange={v => up({ returning: v })} />
          </Row>
          {f.returning ? (
            <FieldRow>
              <Field label="Km/semana antes" unit="km" value={f.pastWeeklyKm} onChangeText={v => up({ pastWeeklyKm: v })} keyboardType="decimal-pad" placeholder="50" />
              <Field label="Parado há" unit="meses" value={f.monthsOff} onChangeText={v => up({ monthsOff: v })} keyboardType="number-pad" placeholder="3" />
            </FieldRow>
          ) : null}
        </Card>

        <View>
          <Label>Prova ou teste recente (opcional, define seus ritmos)</Label>
          <Choice options={[[5, '5k'], [10, '10k'], [21.1, '21k'], [42.2, '42k']]} value={f.recentDist} onChange={v => up({ recentDist: v })} columns={4} />
          <View style={{ marginTop: 10 }}><Field label="Tempo" value={f.recentTime} onChangeText={v => up({ recentTime: v })} placeholder="ex.: 52:30" /></View>
        </View>

        <Row>
          <T style={{ flex: 1 }}>Tive lesão nos últimos 6 meses</T>
          <Toggle label="Lesão recente" value={f.recentInjury} onChange={v => up({ recentInjury: v })} />
        </Row>

        <View>
          <Label>Seu nível</Label>
          <Choice options={LEVELS} value={level} onChange={v => up({ level: v, levelTouched: true })} columns={3} />
          <T muted size={12} style={{ marginTop: 6 }}>Sugerido pelo seu histórico: {LEVELS.find(l => l[0] === suggested)![1].toLowerCase()}.</T>
        </View>
      </View>}

      {step === 1 && <View style={{ gap: 20 }}>
        <View>
          <Choice options={GOALS} value={f.goal} onChange={v => up({ goal: v })} columns={2} />
          <T muted size={13} style={{ marginTop: 8 }}>{GOAL_HINT[f.goal]}</T>
        </View>

        {f.goal !== 'start' ? <View><Label>Modalidade</Label><Choice options={[['road', 'Rua'], ['trail', 'Trail']]} value={f.mode} onChange={v => up({ mode: v })} columns={2} /></View> : null}

        {f.goal === 'race' || f.goal === 'improve' ? (f.mode === 'road' ? (
          <View><Label>Distância</Label><Choice options={[[5, '5k'], [10, '10k'], [21.1, '21k'], [42.2, '42k']]} value={f.goalDist} onChange={v => up({ goalDist: v })} columns={4} /></View>
        ) : (
          <View>
            <FieldRow>
              <Field label="Distância" unit="km" value={f.trailKm} onChangeText={v => up({ trailKm: v })} keyboardType="decimal-pad" placeholder="55" />
              <Field label="Altimetria D+" unit="m" value={f.trailDplus} onChangeText={v => up({ trailDplus: v })} keyboardType="number-pad" placeholder="2000" />
            </FieldRow>
            <T muted size={12} style={{ marginTop: 6 }}>Cada 100 m de subida conta como 1 km a mais de esforço.</T>
          </View>
        )) : null}

        {f.goal === 'race' ? <>
          <Field label="Nome da prova" value={f.raceName} onChangeText={v => up({ raceName: v })} placeholder="ex.: KTR Campos do Jordão" />
          <FieldRow>
            <Field label="Cidade (opcional)" value={f.raceCity} onChangeText={v => up({ raceCity: v })} placeholder="ex.: Campos do Jordão" />
            <Field label="País" value={f.raceCountry} onChangeText={v => up({ raceCountry: v })} placeholder="Brasil" />
          </FieldRow>
          <DateField label="Data da prova" value={f.raceDate} onChange={d => up({ raceDate: d })} min={addDays(today, 14)} />
        </> : null}

        {f.goal === 'improve' ? (
          <View>
            <Label>Duração do ciclo</Label>
            <Choice options={[[8, '8 sem'], [10, '10 sem'], [12, '12 sem'], [16, '16 sem']]} value={f.weeks} onChange={v => up({ weeks: v })} columns={4} />
            <T muted size={12} style={{ marginTop: 6 }}>A tomada de tempo fica em {isoToBR(raceDate ?? today)}.</T>
          </View>
        ) : null}

        {f.goal === 'race' || f.goal === 'improve' ? <Field label="Tempo-alvo (opcional)" value={f.goalTime} onChangeText={v => up({ goalTime: v })} placeholder="ex.: 1:55:00" /> : null}

        {f.goal === 'maintain' ? (
          <Field label="Quantos km por semana quer manter?" unit="km" value={f.maintainKm} onChangeText={v => up({ maintainKm: v })} keyboardType="decimal-pad"
            placeholder={f.weeklyKm || String(DEFAULT_VOLUME[level])} hint="Se deixar em branco, usamos o seu volume atual." />
        ) : null}
      </View>}

      {step === 2 && <RoutineFields value={f} trail={f.mode === 'trail'} onChange={v => up({ ...v, trailDays: v.trailDays ?? f.trailDays, treadmill: !!v.treadmill })} />}

      {step === 3 && profile && <Review profile={profile} today={today} />}
    </Screen>
  );
}

function Review({ profile, today }: { profile: AthleteProfile; today: string }) {
  const m = athleteModel(profile);
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <T muted size={13}>{profile.goal === 'maintain' ? 'Plano contínuo, sem data para acabar'
          : profile.goal === 'start' ? `Desafio final em ${isoToBR(profile.raceDate)}`
          : profile.goal === 'improve' ? `Tomada de tempo em ${isoToBR(profile.raceDate)}`
          : `${profile.raceName || 'Sua prova'} · ${isoToBR(profile.raceDate)}`}</T>
        <Display size={28}>{profile.goal === 'maintain' ? `${profile.maintainKm} km por semana`
          : profile.goal === 'start' ? 'Correr 5 km'
          : profile.mode === 'trail' ? `${profile.trailKm} km · ${profile.trailDplus || 0} m D+` : `${profile.goalDist} km`}</Display>
        {profile.goal !== 'race' ? <T size={13} color={c.accent}>{goalLabel(profile)}</T> : null}
        <Row>
          <Stat label="Começa em" value={`${Math.round(m.startVolume)} km/sem`} />
          {profile.goal === 'race' || profile.goal === 'improve' ? <Stat label="Previsão hoje" value={fmtTime(m.predicted)} /> : null}
        </Row>
        <Row>
          <Stat label="Ritmo leve" value={`${fmtPace(m.paces.E[0])}–${fmtPace(m.paces.E[1])}`} />
          <Stat label="Limiar" value={`${fmtPace(m.paces.T)}/km`} />
        </Row>
        <T muted size={13}>{profile.daysPerWeek} treinos por semana · longão {DAY_LONG[profile.longDay]}</T>
      </Card>
      {planWarnings(profile, m, today).map(w => <Notice key={w} tone={/Retomada/.test(w) ? 'info' : 'warn'}>{w}</Notice>)}
    </View>
  );
}

/** Distância, nome, meta e volume conforme o objetivo escolhido. */
function goalFields(f: { goal: Goal; mode: 'road' | 'trail'; goalDist: number; trailKm: string; trailDplus: string; raceName: string; raceCity: string; raceCountry: string; goalTime: string; maintainKm: string; weeklyKm: string }): Partial<AthleteProfile> & Pick<AthleteProfile, 'mode'> {
  if (f.goal === 'start') return { goal: 'start', mode: 'road', goalDist: 5 };
  if (f.goal === 'maintain') {
    const trail = f.mode === 'trail';
    return { goal: 'maintain', mode: f.mode, goalDist: trail ? undefined : 10, trailKm: trail ? 21 : undefined, trailDplus: trail ? 800 : undefined,
      maintainKm: num(f.maintainKm) || num(f.weeklyKm) || DEFAULT_VOLUME.int };
  }
  const base = { mode: f.mode, goalDist: f.mode === 'road' ? f.goalDist : undefined, trailKm: num(f.trailKm), trailDplus: num(f.trailDplus), goalTime: f.goalTime || undefined };
  return f.goal === 'improve' ? { ...base, goal: 'improve' } : { ...base, goal: 'race', raceName: f.raceName.trim() || undefined, raceCity: f.raceCity.trim() || undefined, raceCountry: f.raceCity.trim() ? f.raceCountry.trim() || undefined : undefined };
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));
