import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import {
  addDays, whySession, hardPaceRange, hrZones, TERRAIN_LABEL, DAY_LONG, DAY_SHORT, estimateMinutes, fmtDuration, fmtPace, freeDaysForMakeup, hrCheck, kmDelta, parseDate, parseTime, previewTest, stepZones, targetLabel, weekday,
  type AthleteProfile, type Feeling, type Session, type Terrain,
} from '@tvc/engine';
import { ElevationProfile, IntensityChart, workoutBlocks } from '../../src/components/Charts';
import { statusOf } from '../../src/components/SessionRow';
import { TerrainPicker } from '../../src/components/TerrainPicker';
import { RouteMap } from '../../src/components/RouteMap';
import { LiveMap, type Selection } from '../../src/components/LiveMap';
import { canUseLiveMap } from '../../src/lib/mapbox';
import { SplitsChart } from '../../src/components/SplitsChart';
import { PoweredByStrava } from '../../src/components/StravaBrand';
import { Icon } from '../../src/components/Icon';
import { Btn, Card, Choice, Display, Kicker, Segmented, Field, FieldRow, IconBtn, Label, Notice, Row, Screen, Stat, StatGrid, T, Tag } from '../../src/components/ui';
import { confirmAction, notify } from '../../src/lib/notify';
import { stravaActivityUrl, useActivityDetail } from '../../src/lib/strava';
import { usePlan } from '../../src/state/PlanContext';
import { c, f, n1 } from '../../src/theme';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const label = (d: string) => `${DAY_SHORT[weekday(d)]} ${parseDate(d).getDate()}`;
const ZONE_COLORS = ['#7D8590', c.easy, c.mid, '#FB923C', c.hard];

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, today, setStatus, move, setTerrain, submitTest } = usePlan();
  const [mode, setMode] = useState<'view' | 'done' | 'move' | 'makeup' | 'test'>('view');
  const [testTime, setTestTime] = useState('');
  const [testKm, setTestKm] = useState('');
  const [testHr, setTestHr] = useState('');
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
  // Só dá para mudar para hoje ou dias à frente, e sem trocar com um treino já feito
  const weekDays = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(week.start, i))
    .filter(x => x !== s.date && x >= plan.planStart && x >= today && !week.sessions.some(y => y.date === x && y.status !== 'pending'));
  const free = freeDaysForMakeup(plan, s.id, today).filter(x => x !== s.date);
  const zones = stepZones(plan.profile, s);
  const testInput = !s.test ? null
    : s.test === '30min' ? (Number(testKm.replace(',', '.')) > 2 ? { km: Number(testKm.replace(',', '.')), minutes: 30, avgHr: Number(testHr) > 80 ? Number(testHr) : null } : null)
    : (parseTime(testTime) ? { km: s.test === 'race' ? s.km : s.test === '5k' ? 5 : 3, minutes: parseTime(testTime)! } : null);
  const preview = testInput ? previewTest(plan.profile, testInput) : null;
  const testRecorded = (plan.tests ?? []).some(t => t.sessionId === s.id);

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
      ? <Btn label={st === 'done' ? 'Desfazer registro' : 'Desfazer'} kind="secondary" onPress={() => {
          const undo = async () => { await setStatus(s.id, 'pending'); back(); };
          if (st !== 'done') { undo(); return; }
          confirmAction('Desfazer o registro?', `O treino volta a ficar pendente e os dados registrados (km, tempo, FC) saem do plano.${s.source === 'strava' ? ' A corrida continua no Strava.' : ''}`, 'Desfazer', undo);
        }} />
      : <Row>
          {s.type !== 'race' ? <Btn label="Mudar dia" kind="secondary" onPress={() => setMode('move')} style={{ width: 118 }} /> : null}
          <Btn label={s.test ? 'Registrar resultado' : 'Marcar como feito'} onPress={() => setMode(s.test ? 'test' : 'done')} style={{ flex: 1 }} />
        </Row>
  ) : mode === 'done' ? (
    <Btn label="Salvar treino" onPress={async () => {
      await setStatus(s.id, 'done', { realKm: Number(realKm.replace(',', '.')) || s.km, rpe, realMin: Number(realMin) || null, feeling, note: note.trim() || null, source: 'manual' });
      back();
    }} />
  ) : mode === 'test' ? (
    !testInput ? <Btn label="Preencha o resultado" disabled onPress={() => {}} />
      : preview?.worse ? (
        <View style={{ gap: 8 }}>
          <Btn label="Foi o dia — não atualizar" onPress={async () => { await submitTest(s.id, s.test!, testInput, false); back(); }} />
          <Btn label="Atualizar mesmo assim" kind="secondary" onPress={async () => { await submitTest(s.id, s.test!, testInput, true); back(); }} />
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Btn label="Atualizar meus ritmos e zonas" onPress={async () => { await submitTest(s.id, s.test!, testInput, true); back(); }} />
          <Btn label="Só registrar" kind="ghost" onPress={async () => { await submitTest(s.id, s.test!, testInput, false); back(); }} />
        </View>
      )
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
          <T muted size={14}><Text style={{ fontFamily: f.display, color: c.ink }}>{n1(s.km)}</Text> km</T>
          <T muted size={14}><Text style={{ fontFamily: f.display, color: c.ink }}>~{fmtDuration(estimateMinutes(plan.profile, s))}</Text></T>
          {s.dplus ? <T muted size={14}><Text style={{ fontFamily: f.display, color: c.ink }}>{s.dplus}</Text> m D+</T> : null}
        </Row>
      </View>

      {/* Depois de feito, o que importa primeiro é como foi; o planejado vem embaixo */}
      {st === 'done' ? <DoneSummary s={s} profile={plan.profile} /> : null}

      {st === 'done' ? <View style={{ marginTop: 6 }}><Kicker>Como foi planejado</Kicker></View> : null}
      {/* Treino contínuo (um bloco só) não precisa do gráfico de estrutura: os passos já dizem tudo */}
      {(s.terrain === 'trail' && s.dplus) || workoutBlocks(s).length > 1 ? (
        <Card style={{ borderRadius: 20 }}>
          <T muted size={12}>{s.terrain === 'trail' && s.dplus ? 'Perfil ilustrativo' : 'Estrutura do treino'}</T>
          {s.terrain === 'trail' && s.dplus && s.type !== 'quality' ? <ElevationProfile session={s} height={72} /> : <IntensityChart session={s} />}
        </Card>
      ) : null}

      {st !== 'done' ? <TerrainPicker session={s} onChange={t => setTerrain(s.id, t)} /> : null}

      <WhyCard lines={whySession(plan, s.id)} />
      {st === 'done' && s.test && mode === 'view' && !testRecorded ? (
        <Notice>
          <T size={13} color="#C9D0D9">{s.test === 'race' ? 'Registre seu tempo: uma prova é o melhor teste para atualizar seus ritmos.' : 'Falta registrar o resultado deste teste para atualizar seus ritmos e zonas.'}</T>
          <Btn label="Registrar resultado" kind="secondary" onPress={() => setMode('test')} style={{ minHeight: 44 }} />
        </Notice>
      ) : null}

      {mode === 'test' && s.test ? (
        <Card>
          <Display size={17}>{s.test === 'race' ? 'Resultado da prova' : 'Resultado do teste'}</Display>
          {s.test === '30min' ? (
            <FieldRow>
              <Field label="Distância em 30 min" unit="km" value={testKm} onChangeText={setTestKm} keyboardType="decimal-pad" placeholder="7.2" />
              <Field label="FC média últimos 20'" unit="bpm" value={testHr} onChangeText={setTestHr} keyboardType="number-pad" placeholder="opcional" />
            </FieldRow>
          ) : (
            <Field label={s.test === 'race' ? `Seu tempo na prova (${s.km} km)` : `Tempo nos ${s.test === '5k' ? 5 : 3} km`} value={testTime} onChangeText={setTestTime} placeholder={s.test === 'race' ? 'ex.: 48:30' : 'ex.: 12:30'} />
          )}
          {preview ? (
            <View style={{ gap: 8 }}>
              <Row>
                <Stat label="Limiar hoje" value={`${fmtPace(preview.beforeT)}/km`} />
                <Stat label="Limiar no teste" value={`${fmtPace(preview.afterT)}/km`} />
              </Row>
              {preview.worse
                ? <Notice tone="warn">O resultado ficou abaixo do seu nível atual. Você estava cansado, doente, dormiu mal ou fez muito calor? Um teste ruim isolado costuma ser o dia, não a sua forma.</Notice>
                : <T muted size={13}>{preview.changePct > 0.5 ? `Você evoluiu ${preview.changePct.toFixed(1)}%. ` : 'Você manteve o nível. '}Ao atualizar, ritmos{s.test === '30min' && testInput?.avgHr ? ' e zonas de FC' : ''} dos próximos treinos mudam.</T>}
            </View>
          ) : null}
        </Card>
      ) : null}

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
          {weekDays.length ? (
            <>
              <Choice options={weekDays.map(x => [x, label(x) + (week.sessions.some(y => y.date === x) ? ' ⇄' : '')] as [string, string])} value="" onChange={doMove} columns={Math.min(4, weekDays.length)} />
              {weekDays.some(x => week.sessions.some(y => y.date === x)) ? <T muted size={12}>⇄ = troca com o treino que já está nesse dia.</T> : null}
            </>
          ) : <T muted size={13}>Não há outro dia livre nesta semana. Se não der para fazer, deixe como está: o plano se ajusta.</T>}
        </Card>
      ) : null}

      <View>
        {s.steps.map((x, i) => {
          const z = zones[i];
          const col = z ? ZONE_COLORS[z - 1] : c.line;
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: i < s.steps.length - 1 ? 1 : 0, borderBottomColor: c.lineSoft }}>
              <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: c.surface, borderWidth: 1, borderColor: col, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: z ? col : c.muted, fontFamily: f.semi, fontSize: 13 }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <T>{x}</T>
                {z ? (
                  <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: c.surface2 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: col }} />
                    <Text style={{ color: c.ink, fontFamily: f.medium, fontSize: 12 }}>{targetLabel(plan.profile, z, x)}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const FEELING_LABEL: Record<Feeling, string> = { easy: 'Fácil demais', ok: 'Na medida', hard: 'Pesado demais' };

/** Resumo do que foi feito: planejado × feito, sensação, observação e link para o Strava. */
/** Treinos cujo mapa interativo já foi aberto nesta sessão do app: ao voltar, abre direto. */
const liveOpened = new Set<string>();

function DoneSummary({ s, profile }: { s: Session; profile: AthleteProfile }) {
  const { setRealTerrain } = usePlan();
  // Mapa e gráficos compartilham o cursor (dedo nos gráficos → ponto no mapa) e o trecho em destaque
  const [cursorIdx, setCursorIdx] = useState<number | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const detail = useActivityDetail(s.activityIds);
  const mapKey = s.activityIds?.join(',') ?? '';
  const [liveOpen, setLiveOpen] = useState(() => liveOpened.has(mapKey));
  const hasLive = canUseLiveMap() && (detail.data?.profile.filter(p => p[4] != null).length ?? 0) > 1;
  const delta = kmDelta(s);
  const deltaText = delta == null || Math.abs(delta) < 0.3 ? 'como planejado' : delta > 0 ? `${delta} km a mais` : `${Math.abs(delta)} km a menos`;
  const strava = !!s.activityIds?.length;
  // Veredito por ritmo só quando o treino é guiado por ritmo e no plano; em subida/trilha ou por esforço, só os números
  const where = s.realTerrain ?? s.terrain ?? null;
  const hilly = where === 'trail' || /subida|ladeira|descida|power hiking|morro/i.test(s.title);
  const mPerKm = s.realKm && s.realDplus ? Math.round(Number(s.realDplus) / Number(s.realKm)) : 0;
  const byPace = (profile.zones?.guide ?? (profile.mode === 'trail' ? 'rpe' : 'pace')) === 'pace';
  const target = s.type === 'quality' && byPace && !hilly ? hardPaceRange(profile, s) : null;
  return (
    <>
      <Card highlight>
        <Row style={{ justifyContent: 'space-between' }}>
          <Display size={17}>Treino feito</Display>
          <T size={12} color={c.accent}>{s.source === 'strava' ? 'via Strava' : 'registrado por você'}</T>
        </Row>
        <StatGrid items={[
          { label: 'Planejado', value: String(s.km), unit: 'km' },
          { label: 'Feito', value: String(s.realKm ?? s.km), unit: 'km' },
          ...(s.realMin ? [{ label: 'Tempo', value: fmtDuration(Number(s.realMin)) }] : []),
          ...(s.realAvgHr ? [{ label: 'FC média', value: String(s.realAvgHr), unit: 'bpm' }] : []),
        ]} />
        <T muted size={13}>{deltaText}{s.realDplus ? ` · ${s.realDplus} m de subida` : ''}{s.feeling ? ` · ${FEELING_LABEL[s.feeling].toLowerCase()}` : ''}{s.rpe ? ` · esforço ${s.rpe}/10` : ''}</T>
        {s.note ? <T size={13}>“{s.note}”</T> : null}
        {hrCheck(profile, s) ? <Notice tone="warn">{hrCheck(profile, s)!}</Notice> : null}

        {s.terrainGuess && s.terrainGuess !== where ? (
          <Notice>
            <T size={13} color="#C9D0D9">
              Parece que foi em {TERRAIN_LABEL[s.terrainGuess].toLowerCase()}: {mPerKm} m de subida por km numa corrida registrada como comum no Strava.
            </T>
            <Row style={{ gap: 8 }}>
              <Btn label={`Sim, foi ${TERRAIN_LABEL[s.terrainGuess].toLowerCase()}`} onPress={() => setRealTerrain(s.id, s.terrainGuess!)} style={{ flex: 1, minHeight: 42 }} />
              <Btn label={where ? `Não, foi ${TERRAIN_LABEL[where].toLowerCase()}` : 'Não'} kind="secondary" onPress={() => setRealTerrain(s.id, (where ?? 'road') as Terrain)} style={{ flex: 1, minHeight: 42 }} />
            </Row>
          </Notice>
        ) : null}
        <View style={{ gap: 6 }}>
          <T muted size={12}>Onde foi feito{s.source === 'strava' && !s.terrainGuess ? ' · detectado pelo Strava' : ''}</T>
          <Segmented<Terrain> options={[['trail', 'Trilha'], ['treadmill', 'Esteira'], ['road', 'Rua']]}
            value={(where ?? 'road') as Terrain} onChange={t => setRealTerrain(s.id, t)} />
        </View>
      </Card>

      {strava ? (
        <Card>
          <Display size={15}>Percurso</Display>
          {hasLive && liveOpen
            ? <LiveMap profile={detail.data!.profile} mapStyle={where === 'trail' ? 'outdoors' : 'dark'} hrZones={hrZones(profile.zones)}
                cursor={cursorIdx} selection={selection} />
            : <RouteMap activityIds={s.activityIds!} style={where === 'trail' ? 'outdoors' : 'dark'}
                onOpenLive={hasLive ? () => { liveOpened.add(mapKey); setLiveOpen(true); } : undefined} />}
        </Card>
      ) : null}
      {strava ? <SplitsChart activityIds={s.activityIds!} preferLaps={s.type === 'quality'}
        target={target} hrZones={hrZones(profile.zones)}
        sharedCursor={{ index: cursorIdx, onChange: setCursorIdx }}
        selection={selection} onSelect={hasLive && liveOpen ? setSelection : undefined} /> : null}
      {strava ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4 }}>
          <Text accessibilityRole="link" onPress={() => Linking.openURL(stravaActivityUrl(s.activityIds![0]))} style={{ color: '#FC5200', fontFamily: f.semi, fontSize: 14, textDecorationLine: 'underline' }}>View on Strava</Text>
          <PoweredByStrava />
        </View>
      ) : null}
    </>
  );
}

/** "Por que este treino?": explicação simples, recolhida por padrão. */
function WhyCard({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  if (!lines.length) return null;
  return (
    <Card style={{ paddingVertical: 12 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 }}>
        <Icon name="info" size={18} color={c.accent} />
        <T weight="semi" size={14} style={{ flex: 1 }}>Por que este treino?</T>
        <T muted size={13}>{open ? 'fechar' : 'ver'}</T>
      </Pressable>
      {open ? lines.map((x, i) => <T key={i} size={13} color="#C9D0D9">{x}</T>) : null}
    </Card>
  );
}
