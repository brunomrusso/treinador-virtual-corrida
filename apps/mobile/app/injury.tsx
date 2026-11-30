import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import type { Severity } from '@tvc/engine';
import { Btn, Chips, Field, H, Label, P, Row } from '../src/components/ui';
import { usePlan } from '../src/state/PlanContext';
import { useColors } from '../src/theme';

const DEFAULT_DAYS: Record<Severity, number> = { leve: 3, moderada: 10, grave: 21 };

export default function InjuryScreen() {
  const { injury } = usePlan();
  const c = useColors();
  const [area, setArea] = useState('');
  const [severity, setSeverity] = useState<Severity>('leve');
  const [days, setDays] = useState(String(DEFAULT_DAYS.leve));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = Math.round(Number(days));
  const valid = n >= 1 && n <= 120;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.card }} contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
      <H size={26}>Registrar lesão</H>
      <Field label="Onde dói?" value={area} onChangeText={setArea} placeholder="ex.: canela direita" />
      <Label>Gravidade</Label>
      <Chips options={[['leve', 'Leve: incomoda, dá para trotar'], ['moderada', 'Moderada: dói ao correr'], ['grave', 'Grave: dói ao andar']]}
        value={severity} onChange={v => { setSeverity(v); if (!touched) setDays(String(DEFAULT_DAYS[v])); }} />
      <Field label="Dias de pausa estimados" value={days} onChangeText={v => { setTouched(true); setDays(v); }} keyboardType="number-pad" />
      <P muted small style={{ marginTop: 8 }}>Se houver diagnóstico, use os dias indicados pelo profissional. Dor aguda, inchaço ou dor ao andar: procure atendimento.</P>
      <Row style={{ marginTop: 20 }}>
        <Btn label={busy ? 'Salvando…' : 'Pausar e readaptar'} kind="primary" disabled={!valid || busy}
          onPress={async () => { setBusy(true); try { await injury({ severity, days: n, area: area.trim() || undefined }); router.back(); } finally { setBusy(false); } }} />
        <Btn label="Cancelar" kind="ghost" onPress={() => router.back()} />
      </Row>
    </ScrollView>
  );
}
