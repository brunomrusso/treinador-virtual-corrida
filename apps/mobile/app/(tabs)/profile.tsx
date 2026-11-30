import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { addDays, athleteModel, fmtPace, fmtTime, hrZones, parseTime, type AthleteProfile } from '@tvc/engine';

const GUIDE_LABEL = { pace: 'ritmo', hr: 'FC', rpe: 'esforço' } as const;
const HR_SOURCE = { lab: 'exame', field: 'teste de 30 min', estimate: 'estimativa' } as const;
import { brToISO, isoToBR, RoutineFields, routineError } from '../../src/components/RoutineFields';
import { Btn, Card, Display, Field, FieldRow, Label, Notice, Row, Screen, Stat, T } from '../../src/components/ui';
import { confirmAction, notify } from '../../src/lib/notify';
import { startStravaConnect } from '../../src/lib/strava';
import { useAuth } from '../../src/state/AuthContext';
import { usePlan } from '../../src/state/PlanContext';
import { c } from '../../src/theme';

export default function Profile() {
  const { plan, today, changeProfile, reset, strava, syncStrava, disconnectStrava } = usePlan();
  const [syncing, setSyncing] = useState(false);
  const { session, signOut } = useAuth();
  const [draft, setDraft] = useState<AthleteProfile | null>(plan?.profile ?? null);
  const [dateBR, setDateBR] = useState(plan ? isoToBR(plan.profile.raceDate) : '');
  const [busy, setBusy] = useState(false);
  if (!plan || !draft) return null;
  const m = athleteModel(plan.profile), pc = m.paces;
  const hz = hrZones(plan.profile.zones);
  const raceDate = brToISO(dateBR);
  const err = routineError(draft) || (!raceDate ? 'Data no formato DD/MM/AAAA.' : raceDate < addDays(today, 7) ? 'A prova precisa estar pelo menos 1 semana à frente.' : '')
    || (draft.goalTime && !parseTime(draft.goalTime) ? 'Tempo-alvo no formato h:mm:ss.' : '');
  const name = String(session?.user.user_metadata?.display_name ?? 'Atleta');

  async function save() {
    if (err || !raceDate) return;
    setBusy(true);
    try { await changeProfile({ ...draft!, raceDate }); router.navigate('/'); } finally { setBusy(false); }
  }
  const injActive = plan.injury && plan.injury.returnDate > today;

  return (
    <Screen>
      <Row>
        <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Display size={24} color={c.accent}>{name.charAt(0).toUpperCase()}</Display>
        </View>
        <View style={{ flex: 1 }}>
          <Display size={22}>{name}</Display>
          <T muted size={13}>{session?.user.email}</T>
        </View>
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Display size={17}>Zonas de treino</Display>
          <T muted size={12}>guia: {GUIDE_LABEL[plan.profile.zones?.guide ?? (m.trail ? 'rpe' : 'pace')]}</T>
        </Row>
        <Row><Stat label="Z2 · leve" value={hz ? `${hz[1].min}–${hz[1].max}` : `${fmtPace(pc.E[0])}–${fmtPace(pc.E[1])}`} /><Stat label="Z4 · limiar" value={hz ? `${hz[3].min}–${hz[3].max}` : fmtPace(pc.T)} /></Row>
        <T muted size={12}>{hz ? `FC em bpm (${HR_SOURCE[plan.profile.zones!.hrSource!]}). Limiar em ritmo: ${fmtPace(pc.T)}/km.` : 'Ritmos em min/km. Cadastre sua FC para treinar também por frequência cardíaca.'}</T>
        <Btn label="Configurar zonas" kind="secondary" onPress={() => router.push('/zones')} />
        {plan.tests?.length ? (
          <View style={{ gap: 6 }}>
            <Label>Evolução nos testes</Label>
            {plan.tests.slice().reverse().slice(0, 5).map((t, i) => (
              <Row key={i} style={{ justifyContent: 'space-between' }}>
                <T size={13}>{isoToBR(t.date)} · {t.kind === '30min' ? `30 min: ${t.km} km` : `${t.kind === '5k' ? 5 : 3} km em ${fmtTime(t.minutes)}`}</T>
                <T muted size={13}>VDOT {t.vdot}{t.applied ? '' : ' · não aplicado'}</T>
              </Row>
            ))}
          </View>
        ) : null}
      </Card>

      <Card>
        <Display size={17}>Rotina e prova</Display>
        <RoutineFields value={draft} trail={draft.mode === 'trail'} onChange={v => setDraft({ ...draft, ...v })} />
        <FieldRow>
          <Field label="Data da prova" value={dateBR} onChangeText={setDateBR} placeholder="DD/MM/AAAA" />
          <Field label="Tempo-alvo" value={draft.goalTime ?? ''} onChangeText={v => setDraft({ ...draft, goalTime: v || undefined })} placeholder="opcional" />
        </FieldRow>
        {err ? <T size={13} color={c.danger}>{err}</T> : null}
        <Btn label={busy ? 'Salvando…' : 'Salvar e readaptar o plano'} onPress={save} disabled={!!err || busy} />
        <T muted size={12}>Treinos já feitos ficam no histórico; só o que vem pela frente é recalculado.</T>
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Display size={17}>Strava</Display>
          {strava?.connected ? <T size={12} color={c.accent}>Conectado</T> : strava === null ? <T muted size={12}>Verificando…</T> : <T muted size={12}>Não conectado</T>}
        </Row>
        {strava?.connected ? <>
          <T muted size={13}>Conta: {strava.athleteName ?? 'Strava'}{strava.lastSyncAt ? ` · última sincronização ${new Date(strava.lastSyncAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}</T>
          <T muted size={13}>Suas corridas do Strava marcam os treinos como feitos automaticamente, com km, tempo e subida reais.</T>
          <Btn label={syncing ? 'Sincronizando…' : 'Sincronizar agora'} kind="secondary" disabled={syncing} onPress={async () => { setSyncing(true); try { await syncStrava(); } finally { setSyncing(false); } }} />
          <Btn label="Desconectar Strava" kind="ghost" onPress={() => confirmAction('Desconectar o Strava?', 'Os treinos já importados continuam no seu histórico.', 'Desconectar', disconnectStrava)} />
        </> : <>
          <T muted size={13}>Conecte para que suas corridas (de qualquer relógio que envia ao Strava) marquem os treinos como feitos sozinhas.</T>
          <Btn label="Conectar com o Strava" onPress={() => startStravaConnect().catch(e => notify('Strava', e?.message ?? ''))} style={{ backgroundColor: '#FC4C02' }} textColor="#FFFFFF" />
        </>}
      </Card>

      <Card>
        <Display size={17}>Lesão ou dor</Display>
        {injActive
          ? <Notice tone="injury">{`Pausa ativa até ${isoToBR(plan.injury!.returnDate)}. Quando estiver bem, use o aviso na aba Hoje.`}</Notice>
          : <><T muted size={13}>Registre para pausar o plano e voltar com carga reduzida.</T><Btn label="Registrar lesão" kind="secondary" onPress={() => router.push('/injury')} /></>}
      </Card>

      <Card>
        <Btn label="Refazer plano do zero" kind="secondary" onPress={() => confirmAction('Refazer o plano?', 'O ciclo atual será arquivado e você passará pelo cadastro de novo.', 'Refazer', reset)} />
        <Btn label="Sair da conta" kind="ghost" onPress={signOut} />
        <T muted size={12} style={{ textAlign: 'center' }}>O app não substitui orientação médica. Em caso de dor forte ou persistente, procure um profissional.</T>
      </Card>
    </Screen>
  );
}
