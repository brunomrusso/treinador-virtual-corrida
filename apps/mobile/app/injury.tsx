import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { Severity } from '@tvc/engine';
import { Btn, Choice, Display, Field, IconBtn, Label, Notice, Row, Screen, T } from '../src/components/ui';
import { usePlan } from '../src/state/PlanContext';

const DEFAULT_DAYS: Record<Severity, number> = { leve: 3, moderada: 10, grave: 21 };

export default function InjuryScreen() {
  const { injury } = usePlan();
  const [area, setArea] = useState('');
  const [severity, setSeverity] = useState<Severity>('leve');
  const [days, setDays] = useState(String(DEFAULT_DAYS.leve));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = Math.round(Number(days));
  const valid = n >= 1 && n <= 120;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen footer={<Btn label={busy ? 'Salvando…' : 'Pausar e readaptar o plano'} disabled={!valid || busy}
      onPress={async () => { setBusy(true); try { await injury({ severity, days: n, area: area.trim() || undefined }); back(); } finally { setBusy(false); } }} />}>
      <Row><IconBtn icon="close" label="Fechar" onPress={back} /></Row>
      <View style={{ gap: 6 }}>
        <Display size={28}>Registrar lesão</Display>
        <T muted>O plano pausa até você voltar e recomeça com carga reduzida.</T>
      </View>
      <Field label="Onde dói?" value={area} onChangeText={setArea} placeholder="ex.: canela direita" />
      <View>
        <Label>Gravidade</Label>
        <Choice options={[['leve', 'Leve · dá para trotar'], ['moderada', 'Moderada · dói ao correr'], ['grave', 'Grave · dói ao andar']]}
          value={severity} onChange={v => { setSeverity(v); if (!touched) setDays(String(DEFAULT_DAYS[v])); }} columns={1} />
      </View>
      <Field label="Dias de pausa estimados" unit="dias" value={days} onChangeText={v => { setTouched(true); setDays(v); }} keyboardType="number-pad" />
      <Notice tone="injury">Se houver diagnóstico, use os dias indicados pelo profissional. Dor aguda, inchaço ou dor ao andar: procure atendimento.</Notice>
    </Screen>
  );
}
