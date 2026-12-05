import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import {
  athleteModel, fmtPace, hrZones, paceZones, parseTime, ZONE_RPE,
  type AthleteProfile, type Guide, type HrSource, type ZoneSettings,
} from '@tvc/engine';
import { FitnessSource } from '../src/components/FitnessSource';
import { Btn, Card, Choice, Display, Field, FieldRow, IconBtn, Label, Notice, Row, Screen, Segmented, T } from '../src/components/ui';
import { usePlan } from '../src/state/PlanContext';
import { c, f } from '../src/theme';

const ZONE_COLORS = ['#7D8590', c.easy, c.mid, '#FB923C', c.hard];
const num = (s: string) => { const n = Number(String(s).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : undefined; };
const str = (n?: number) => (n ? String(n) : '');

/** Zonas de treino: por onde se guiar (ritmo, FC ou esforço) e de onde vêm as zonas. */
export default function ZonesScreen() {
  // O formulário só monta com o plano carregado (ao abrir /zones direto, o plano chega depois)
  const { plan } = usePlan();
  return plan ? <ZonesForm /> : null;
}

function ZonesForm() {
  const { plan, changeProfile } = usePlan();
  const p0 = plan?.profile;
  const z0 = p0?.zones;
  const [guide, setGuide] = useState<Guide>(z0?.guide ?? (p0?.mode === 'trail' ? 'rpe' : 'pace'));
  const [source, setSource] = useState<HrSource>(z0?.hrSource ?? 'estimate');
  const [v, setV] = useState({
    vt1Hr: str(z0?.vt1Hr), vt2Hr: str(z0?.vt2Hr), vt1Kmh: str(z0?.vt1Kmh), vt2Kmh: str(z0?.vt2Kmh),
    lthr: str(z0?.lthr), maxHr: str(z0?.maxHr), restHr: str(z0?.restHr),
    refDist: p0?.recentDist ? Number(p0.recentDist) : 3, refTime: p0?.recentTime ?? '',
  });
  const [busy, setBusy] = useState(false);
  const up = (patch: Partial<typeof v>) => setV(prev => ({ ...prev, ...patch }));

  const zones: ZoneSettings = useMemo(() => ({
    guide, hrSource: source,
    ...(source === 'lab' ? { vt1Hr: num(v.vt1Hr), vt2Hr: num(v.vt2Hr), vt1Kmh: num(v.vt1Kmh), vt2Kmh: num(v.vt2Kmh) } : {}),
    ...(source === 'field' ? { lthr: num(v.lthr) } : {}),
    maxHr: num(v.maxHr), ...(source === 'estimate' ? { restHr: num(v.restHr) } : {}),
  }), [guide, source, v]);
  if (!plan || !p0) return null;

  const timeOk = !v.refTime || !!parseTime(v.refTime);
  const draft: AthleteProfile = { ...p0, zones, ...(v.refTime && timeOk ? { recentDist: v.refDist, recentTime: v.refTime } : {}) };
  const hz = hrZones(zones);
  const pz = paceZones(athleteModel(draft));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const hrMissing = guide === 'hr' && !hz;

  return (
    <Screen footer={<Btn label={busy ? 'Salvando…' : 'Salvar zonas'} disabled={busy || !timeOk || hrMissing}
      onPress={async () => { setBusy(true); try { await changeProfile(draft, 'Zonas de treino atualizadas: os alvos dos próximos treinos já seguem os novos valores.'); back(); } finally { setBusy(false); } }} />}>
      <Row><IconBtn icon="back" label="Voltar" onPress={back} /></Row>
      <View style={{ gap: 6 }}>
        <Display size={28}>Zonas de treino</Display>
        <T muted>Escolha por onde se guiar. O app mostra a zona de cada parte do treino.</T>
      </View>

      <View style={{ gap: 8 }}>
        <Label>Guiar meus treinos por</Label>
        <Segmented options={[['pace', 'Ritmo'], ['hr', 'Freq. cardíaca'], ['rpe', 'Esforço']]} value={guide} onChange={setGuide} />
        <T muted size={12}>
          {guide === 'hr' ? 'Rodagens e longões por FC. Tiros curtos (até 3 min) continuam por ritmo: a FC demora a subir.'
            : guide === 'rpe' ? 'Esforço percebido de 1 a 10. É o padrão para trail, onde o ritmo não diz nada na subida.'
            : 'Ritmo por km. É o mais comum na rua.'}
        </T>
      </View>

      <Card>
        <Display size={17}>Frequência cardíaca</Display>
        <Choice options={[['lab', 'Exame (ergoespirométrico)'], ['field', 'Teste de 30 min'], ['estimate', 'Estimativa']]} value={source} onChange={setSource} columns={1} />
        {source === 'lab' ? <>
          <T muted size={12}>Use os números do laudo: FC e velocidade no 1º limiar (aeróbio) e no 2º (anaeróbio).</T>
          <FieldRow>
            <Field label="FC no 1º limiar" unit="bpm" value={v.vt1Hr} onChangeText={x => up({ vt1Hr: x })} keyboardType="number-pad" placeholder="150" />
            <Field label="FC no 2º limiar" unit="bpm" value={v.vt2Hr} onChangeText={x => up({ vt2Hr: x })} keyboardType="number-pad" placeholder="172" />
          </FieldRow>
          <FieldRow>
            <Field label="Velocidade 1º limiar" unit="km/h" value={v.vt1Kmh} onChangeText={x => up({ vt1Kmh: x })} keyboardType="decimal-pad" placeholder="10.5" />
            <Field label="Velocidade 2º limiar" unit="km/h" value={v.vt2Kmh} onChangeText={x => up({ vt2Kmh: x })} keyboardType="decimal-pad" placeholder="13.5" />
          </FieldRow>
          <T muted size={12}>Com as velocidades, o exame também define seus ritmos de leve e de limiar.</T>
        </> : null}
        {source === 'field' ? <>
          <T muted size={12}>Corra 30 minutos no máximo sustentável, em terreno plano. A FC média dos últimos 20 minutos é a sua FC de limiar.</T>
          <Field label="FC média dos últimos 20 min" unit="bpm" value={v.lthr} onChangeText={x => up({ lthr: x })} keyboardType="number-pad" placeholder="168" />
        </> : null}
        {source === 'estimate' ? <>
          <T muted size={12}>Menos precisa. Use a maior FC que já viu no relógio num esforço máximo e a FC ao acordar.</T>
          <FieldRow>
            <Field label="FC máxima" unit="bpm" value={v.maxHr} onChangeText={x => up({ maxHr: x })} keyboardType="number-pad" placeholder="188" />
            <Field label="FC de repouso" unit="bpm" value={v.restHr} onChangeText={x => up({ restHr: x })} keyboardType="number-pad" placeholder="52" />
          </FieldRow>
        </> : <Field label="FC máxima (opcional)" unit="bpm" value={v.maxHr} onChangeText={x => up({ maxHr: x })} keyboardType="number-pad" placeholder="188" />}
        {hrMissing ? <Notice tone="warn">Preencha os dados acima para calcular suas zonas de FC.</Notice> : null}
      </Card>

      <Card>
        <Display size={17}>Ritmo</Display>
        <T muted size={12}>Vem de uma prova ou teste recente. O mais comum é um teste de 3 km; para provas longas, prefira 5 km ou o teste de 30 min.</T>
        <Choice options={[[3, '3k'], [5, '5k'], [10, '10k'], [21.1, '21k']]} value={v.refDist} onChange={x => up({ refDist: x })} columns={4} />
        <Field label="Tempo" value={v.refTime} onChangeText={x => up({ refTime: x })} placeholder="ex.: 12:30" />
        {!timeOk ? <T size={12} color={c.danger}>Use o formato mm:ss ou h:mm:ss.</T> : null}
      </Card>

      <Card>
        <Display size={17}>Suas zonas</Display>
        <FitnessSource />
        {pz.map((z, i) => (
          <Row key={z.zone} style={{ paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft }}>
            <View style={{ width: 34, height: 26, borderRadius: 8, backgroundColor: ZONE_COLORS[i], alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: f.semi, fontSize: 12, color: c.accentInk }}>Z{z.zone}</Text>
            </View>
            <T size={14} style={{ flex: 1 }}>{z.name}</T>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: f.displaySemi, fontSize: 14, color: guide === 'pace' ? c.ink : c.muted }}>{fmtPace(z.fast)}–{fmtPace(z.slow)}/km</Text>
              <Text style={{ fontFamily: f.body, fontSize: 12, color: guide === 'hr' ? c.ink : c.muted }}>
                {hz ? `${hz[i].min}–${hz[i].max} bpm · ` : ''}esforço {ZONE_RPE[i]}
              </Text>
            </View>
          </Row>
        ))}
        <T muted size={12}>O app agenda testes nas semanas de recuperação para acompanhar sua evolução e atualizar as zonas.</T>
      </Card>
    </Screen>
  );
}
