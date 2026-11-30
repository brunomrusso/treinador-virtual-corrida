import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { athleteModel, fmtPace, parseTime, addDays, type AthleteProfile } from '@tvc/engine';
import { PlanHeader } from '../../src/components/PlanHeader';
import { brToISO, isoToBR, RoutineFields, routineError } from '../../src/components/RoutineFields';
import { Btn, Card, Field, H, P, Row, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/state/AuthContext';
import { usePlan } from '../../src/state/PlanContext';
import { useColors } from '../../src/theme';

export default function Profile() {
  const { plan, today, changeProfile, reset } = usePlan();
  const { session, signOut } = useAuth();
  const c = useColors();
  const [draft, setDraft] = useState<AthleteProfile | null>(plan?.profile ?? null);
  const [dateBR, setDateBR] = useState(plan ? isoToBR(plan.profile.raceDate) : '');
  const [busy, setBusy] = useState(false);
  if (!plan || !draft) return null;
  const m = athleteModel(plan.profile), pc = m.paces;
  const raceDate = brToISO(dateBR);
  const err = routineError(draft) || (!raceDate ? 'Data no formato DD/MM/AAAA.' : raceDate < addDays(today, 7) ? 'A prova precisa estar pelo menos 1 semana à frente.' : '')
    || (draft.goalTime && !parseTime(draft.goalTime) ? 'Tempo-alvo no formato h:mm:ss.' : '');

  async function save() {
    if (err || !raceDate) return;
    setBusy(true);
    try { await changeProfile({ ...draft!, raceDate }); router.navigate('/'); } finally { setBusy(false); }
  }
  const injActive = plan.injury && plan.injury.returnDate > today;

  return (
    <Screen header={<PlanHeader plan={plan} today={today} />}>
      <Card>
        <H>{session?.user.user_metadata?.display_name || 'Atleta'}</H>
        <P muted small>{session?.user.email} · VDOT estimado {m.vdot.toFixed(1)}</P>
        {([['Leve', `${fmtPace(pc.E[0])}–${fmtPace(pc.E[1])}/km`], ['Maratona', `${fmtPace(pc.M)}/km`], ['Limiar', `${fmtPace(pc.T)}/km`], ['Intervalado', `${fmtPace(pc.I)}/km`], ['Ritmo de prova', `${fmtPace(pc.P)}/km`]] as const)
          .map(([k, v]) => <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 6 }}><P muted>{k}</P><P style={{ fontWeight: '600' }}>{v}</P></Row>)}
        {m.trail ? <P muted small>No trail, use o esforço (RPE) como guia; os ritmos valem para trechos planos.</P> : null}
      </Card>

      <Card>
        <H>Rotina e prova</H>
        <RoutineFields value={draft} onChange={v => setDraft({ ...draft, ...v })} />
        <Row style={{ alignItems: 'flex-start' }}>
          <Field label="Data da prova" value={dateBR} onChangeText={setDateBR} placeholder="DD/MM/AAAA" />
          <Field label="Tempo-alvo" value={draft.goalTime ?? ''} onChangeText={v => setDraft({ ...draft, goalTime: v || undefined })} placeholder="opcional" />
        </Row>
        {err ? <P small style={{ color: c.accentText, marginTop: 10 }}>{err}</P> : null}
        <Btn label={busy ? 'Salvando…' : 'Salvar e readaptar o plano'} kind="primary" onPress={save} disabled={!!err || busy} style={{ marginTop: 16 }} />
        <P muted small style={{ marginTop: 6 }}>Treinos já feitos ficam no histórico; só o que vem pela frente é recalculado.</P>
      </Card>

      <Card>
        <H>Lesão ou dor</H>
        {injActive
          ? <P muted small>Pausa ativa até {isoToBR(plan.injury!.returnDate)}. Use o aviso na aba Hoje quando estiver bem.</P>
          : <><P muted small>Registre para pausar o plano e voltar com carga reduzida.</P><Btn label="Registrar lesão" onPress={() => router.push('/injury')} style={{ marginTop: 12, alignSelf: 'flex-start' }} /></>}
      </Card>

      <Card>
        <Row>
          <Btn label="Refazer plano do zero" kind="ghost" onPress={() => Alert.alert('Refazer o plano?', 'O ciclo atual será arquivado e você passará pelo cadastro de novo.', [
            { text: 'Cancelar', style: 'cancel' }, { text: 'Refazer', style: 'destructive', onPress: reset }])} />
          <Btn label="Sair" kind="ghost" onPress={signOut} />
        </Row>
        <Text style={{ color: c.muted, fontSize: 13, marginTop: 10 }}>Este app não substitui orientação médica. Em caso de dor forte ou persistente, procure um profissional.</Text>
      </Card>
    </Screen>
  );
}
