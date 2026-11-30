import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { addDays, DAY_LONG, DAY_SHORT, freeDaysForMakeup, parseDate, weekday } from '@tvc/engine';
import { statusOf } from '../../src/components/SessionRow';
import { Btn, Chips, Field, H, Label, Notice, P, Row, Tag } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { useColors } from '../../src/theme';
import { notify } from '../../src/lib/notify';
import { TerrainPicker } from '../../src/components/TerrainPicker';

const label = (d: string) => `${DAY_SHORT[weekday(d)]} ${parseDate(d).getDate()}`;

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, today, setStatus, move, setTerrain } = usePlan();
  const c = useColors();
  const [mode, setMode] = useState<'view' | 'done' | 'move' | 'makeup'>('view');
  const [realKm, setRealKm] = useState('');
  const [rpe, setRpe] = useState<number | null>(null);
  if (!plan) return null;
  const week = plan.weeks.find(w => w.sessions.some(s => s.id === id));
  const s = week?.sessions.find(x => x.id === id);
  if (!week || !s) return <View style={{ flex: 1, backgroundColor: c.card, padding: 20 }}><P>Treino não encontrado.</P></View>;
  const st = statusOf(s, today);
  const weekDays = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(week.start, i)).filter(d => d !== s.date && d >= plan.planStart);
  const free = freeDaysForMakeup(plan, s.id, today).filter(d => d !== s.date);

  async function doMove(d: string) {
    const warn = await move(s!.id, d);
    router.back();
    if (warn) notify('Treino movido', warn);
  }
  async function skip() {
    await setStatus(s!.id, 'skipped');
    if (s!.type === 'long' || s!.type === 'quality') setMode('makeup'); else router.back();
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.card }} contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
      <Row><Tag type={s.type} /><P muted small>{DAY_LONG[weekday(s.date)]}, {parseDate(s.date).getDate()}/{parseDate(s.date).getMonth() + 1}</P></Row>
      <View style={{ marginTop: 10 }}><H size={26}>{s.title} · {s.km} km</H></View>
      {s.dplus ? <P muted small>{s.dplus} m D+</P> : null}
      <TerrainPicker session={s} onChange={t => setTerrain(s.id, t)} />
      <View style={{ marginTop: 12 }}>{s.steps.map((x, i) => <P key={i} style={{ marginVertical: 3 }}>{i + 1}. {x}</P>)}</View>
      {st === 'done' ? <P style={{ marginTop: 12, fontWeight: '600' }}>Feito{s.realKm ? ` · ${s.realKm} km` : ''}{s.rpe ? ` · esforço ${s.rpe}/10` : ''}</P> : null}

      {mode === 'makeup' ? (
        <Notice>
          <P small>Esse era um treino-chave. {free.length ? 'Quer remarcar para um dia livre desta semana?' : 'Não há dia livre nesta semana — siga o plano, sem compensar dobrando.'}</P>
          {free.length ? <View style={{ marginTop: 8 }}><Chips options={free.map(d => [d, label(d)] as [string, string])} value="" onChange={doMove} /></View> : null}
          <Btn label="Agora não" kind="ghost" onPress={() => router.back()} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
        </Notice>
      ) : null}

      {mode === 'done' ? (
        <View>
          <Field label="Km realizados" value={realKm} onChangeText={setRealKm} keyboardType="decimal-pad" placeholder={String(s.km)} />
          <Label>Esforço percebido (1 = muito leve, 10 = máximo)</Label>
          <Chips options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [n, String(n)] as [number, string])} value={rpe ?? -1} onChange={setRpe} />
          <Btn label="Confirmar" kind="primary" style={{ marginTop: 16 }}
            onPress={async () => { await setStatus(s.id, 'done', { realKm: Number(realKm.replace(',', '.')) || s.km, rpe }); router.back(); }} />
        </View>
      ) : null}

      {mode === 'move' ? (
        <View>
          <Label>Mover para (na mesma semana)</Label>
          <Chips options={weekDays.map(d => [d, label(d) + (week.sessions.some(x => x.date === d) ? ' ⇄' : '')] as [string, string])} value="" onChange={doMove} />
          <P muted small style={{ marginTop: 6 }}>⇄ = troca com o treino que já está nesse dia.</P>
        </View>
      ) : null}

      {mode === 'view' ? (
        <Row style={{ marginTop: 20 }}>
          {st !== 'done' ? <Btn label="Feito" kind="primary" onPress={() => setMode('done')} /> : null}
          {st === 'pending' || st === 'missed' ? <Btn label="Não fiz" onPress={skip} /> : null}
          {st === 'done' || st === 'skipped' ? <Btn label="Desfazer" onPress={async () => { await setStatus(s.id, 'pending'); router.back(); }} /> : null}
          {s.type !== 'race' && st !== 'done' ? <Btn label="Mudar dia" onPress={() => setMode('move')} /> : null}
          <Btn label="Fechar" kind="ghost" onPress={() => router.back()} />
        </Row>
      ) : null}
    </ScrollView>
  );
}
