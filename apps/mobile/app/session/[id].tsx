import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { addDays, DAY_LONG, DAY_SHORT, estimateMinutes, fmtDuration, freeDaysForMakeup, kmDelta, parseDate, weekday, type Feeling, type Session } from '@tvc/engine';
import { ElevationProfile, IntensityChart } from '../../src/components/Charts';
import { statusOf } from '../../src/components/SessionRow';
import { TerrainPicker } from '../../src/components/TerrainPicker';
import { Btn, Card, Choice, Display, Field, FieldRow, IconBtn, Label, Notice, Row, Screen, Stat, T, Tag } from '../../src/components/ui';
import { notify } from '../../src/lib/notify';
import { stravaActivityUrl } from '../../src/lib/strava';
import { usePlan } from '../../src/state/PlanContext';
import { c, f } from '../../src/theme';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const label = (d: string) => `${DAY_SHORT[weekday(d)]} ${parseDate(d).getDate()}`;
const stepColor = (t: string) => (/aquecimento|desaquecimento|leve|caminhada|trote/i.test(t) && !/×/.test(t) ? c.easy : /×|forte|ritmo|limiar|subida|blocos/i.test(t) ? c.hard : c.mid);

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, today, setStatus, move, setTerrain } = usePlan();
  const [mode, setMode] = useState<'view' | 'done' | 'move' | 'makeup'>('view');
  const [realKm, setRealKm] = useState('');
  const [rpe, setRpe] = useState<number | null>(null);
  const [realMin, setRealMin] = useState('');
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [note, setNote] = useState('');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!plan) return null;
  const week = plan.weeks.find(w => w.sessions.some(s => s.id === id));
  const s = week?.sessions.find(x => x.id === id);
  if (!week || !s) return <Screen><IconBtn icon="back" label="Voltar" onPress={back} /><T>Treino não encontrado.</T></Screen>;
  const st = statusOf(s, today);
  const d = parseDate(s.date);
  const weekDays = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(week.start, i)).filter(x => x !== s.date && x >= plan.planStart);
  const free = freeDaysForMakeup(plan, s.id, today).filter(x => x !== s.date);

  async function doMove(to: string) {
    const warn = await move(s!.id, to);
    back();
    if (warn) notify('Treino movido', warn);
  }
  async function skip() {
    await setStatus(s!.id, 'skipped');
    if (s!.type === 'long' || s!.type === 'quality') setMode('makeup'); else back();
  }

  const footer = mode === 'view' ? (
    st === 'done' || st === 'skipped'
      ? <Btn label="Desfazer" kind="secondary" onPress={async () => { await setStatus(s.id, 'pending'); back(); }} />
      : <Row>
          {s.type !== 'race' ? <Btn label="Mudar dia" kind="secondary" onPress={() => setMode('move')} style={{ width: 118 }} /> : null}
          <Btn label="Marcar como feito" onPress={() => setMode('done')} style={{ flex: 1 }} />
        </Row>
  ) : mode === 'done' ? (
    <Btn label="Salvar treino" onPress={async () => {
      await setStatus(s.id, 'done', { realKm: Number(realKm.replace(',', '.')) || s.km, rpe, realMin: Number(realMin) || null, feeling, note: note.trim() || null, source: 'manual' });
      back();
    }} />
  ) : <Btn label="Cancelar" kind="secondary" onPress={() => (mode === 'makeup' ? back() : setMode('view'))} />;

  return (
    <Screen footer={footer}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconBtn icon="back" label="Voltar" onPress={back} />
        <T muted size={13}>{DAY_LONG[weekday(s.date)][0].toUpperCase() + DAY_LONG[weekday(s.date)].slice(1)}, {d.getDate()} de {MONTHS[d.getMonth()]}</T>
        <View style={{ width: 44 }} />
      </Row>

      <View style={{ gap: 6 }}>
        <Tag type={s.type} />
        <Display size={28}>{s.title}</Display>
        <Row style={{ gap: 14 }}>
          <T muted size={14}><Text style={{ fontFamily: f.display, color: c.ink }}>{s.km}</Text> km</T>
          <T muted size={14}><Text style={{ fontFamily: f.display, color: c.ink }}>~{fmtDuration(estimateMinutes(plan.profile, s))}</Text></T>
          {s.dplus ? <T muted size={14}><Text style={{ fontFamily: f.display, color: c.ink }}>{s.dplus}</Text> m D+</T> : null}
        </Row>
      </View>

      <Card style={{ borderRadius: 20 }}>
        <T muted size={12}>{s.terrain === 'trail' && s.dplus ? 'Perfil ilustrativo' : 'Estrutura do treino'}</T>
        {s.terrain === 'trail' && s.dplus && s.type !== 'quality' ? <ElevationProfile session={s} height={72} /> : <IntensityChart session={s} />}
      </Card>

      <TerrainPicker session={s} onChange={t => setTerrain(s.id, t)} />

      {st === 'done' ? <DoneSummary s={s} /> : null}

      {mode === 'makeup' ? (
        <Notice tone="warn">
          <T size={13} color="#E9DDB8">Esse era um treino-chave. {free.length ? 'Quer remarcar para um dia livre desta semana?' : 'Não há dia livre nesta semana — siga o plano, sem compensar dobrando.'}</T>
          {free.length ? <Choice options={free.map(x => [x, label(x)] as [string, string])} value="" onChange={doMove} /> : null}
        </Notice>
      ) : null}

      {mode === 'done' ? (
        <Card>
          <Display size={17}>Como foi?</Display>
          <Choice options={[['easy', 'Fácil demais'], ['ok', 'Na medida'], ['hard', 'Pesado demais']]} value={feeling ?? ('' as Feeling)} onChange={setFeeling} columns={3} />
          <FieldRow>
            <Field label="Km feitos" unit="km" value={realKm} onChangeText={setRealKm} keyboardType="decimal-pad" placeholder={String(s.km)} />
            <Field label="Tempo" unit="min" value={realMin} onChangeText={setRealMin} keyboardType="number-pad" placeholder={String(Math.round(estimateMinutes(plan.profile, s)))} />
          </FieldRow>
          <View>
            <Label>Esforço percebido (1 = muito leve, 10 = máximo)</Label>
            <Choice options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [n, String(n)] as [number, string])} value={rpe ?? -1} onChange={setRpe} columns={5} />
          </View>
          <Field label="Observações (opcional)" value={note} onChangeText={setNote} placeholder="ex.: dor leve no joelho no km 8" multiline maxLength={500} />
          <T muted size={12}>Se você marcar dois treinos da semana como pesados demais, a semana seguinte não sobe de volume.</T>
        </Card>
      ) : null}

      {mode === 'move' ? (
        <Card>
          <Label>Mover para (na mesma semana)</Label>
          <Choice options={weekDays.map(x => [x, label(x) + (week.sessions.some(y => y.date === x) ? ' ⇄' : '')] as [string, string])} value="" onChange={doMove} columns={4} />
          <T muted size={12}>⇄ = troca com o treino que já está nesse dia.</T>
        </Card>
      ) : null}

      <View>
        {s.steps.map((x, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: i < s.steps.length - 1 ? 1 : 0, borderBottomColor: c.lineSoft }}>
            <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: c.surface, borderWidth: 1, borderColor: stepColor(x), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: stepColor(x), fontFamily: f.semi, fontSize: 13 }}>{i + 1}</Text>
            </View>
            <T style={{ flex: 1 }}>{x}</T>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const FEELING_LABEL: Record<Feeling, string> = { easy: 'Fácil demais', ok: 'Na medida', hard: 'Pesado demais' };

/** Resumo do que foi feito: planejado × feito, sensação, observação e link para o Strava. */
function DoneSummary({ s }: { s: Session }) {
  const delta = kmDelta(s);
  const deltaText = delta == null || Math.abs(delta) < 0.3 ? 'como planejado' : delta > 0 ? `${delta} km a mais` : `${Math.abs(delta)} km a menos`;
  return (
    <Card highlight>
      <Row style={{ justifyContent: 'space-between' }}>
        <Display size={17}>Treino feito</Display>
        <T size={12} color={c.accent}>{s.source === 'strava' ? 'via Strava' : 'registrado por você'}</T>
      </Row>
      <Row>
        <Stat label="Planejado" value={`${s.km} km`} />
        <Stat label="Feito" value={`${s.realKm ?? s.km} km`} />
        {s.realMin ? <Stat label="Tempo" value={fmtDuration(Number(s.realMin))} /> : null}
      </Row>
      <T muted size={13}>{deltaText}{s.realDplus ? ` · ${s.realDplus} m de subida` : ''}{s.feeling ? ` · ${FEELING_LABEL[s.feeling].toLowerCase()}` : ''}{s.rpe ? ` · esforço ${s.rpe}/10` : ''}</T>
      {s.note ? <T size={13}>“{s.note}”</T> : null}
      {s.activityIds?.length ? (
        <Text accessibilityRole="link" onPress={() => Linking.openURL(stravaActivityUrl(s.activityIds![0]))} style={{ color: '#FC4C02', fontFamily: f.semi, fontSize: 13 }}>Ver no Strava</Text>
      ) : null}
    </Card>
  );
}
