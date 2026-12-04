import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { athleteModel, fmtShort, fmtTime, goalLabel, raceDayLabel, recoveryDays, type Race } from '@tvc/engine';
import { useState } from 'react';
import { Btn, Card, Display, Row, Screen, T, PageHeader, TextLink } from '../../src/components/ui';
import { usePlan } from '../../src/state/PlanContext';
import { c, f } from '../../src/theme';

/** Calendário de provas: a prova alvo (A) e as provas B/C do ciclo. */
export default function Races() {
  const { plan, today, dropTarget, reset } = usePlan();
  const [cancelling, setCancelling] = useState(false);
  if (!plan) return null;
  const hasTarget = (plan.profile.goal ?? 'race') === 'race';
  const p = plan.profile;
  const m = athleteModel(p);
  const all = plan.weeks.flatMap(w => w.sessions);
  const races = [...(plan.races ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const upcoming = races.filter(r => r.date >= today);
  const past = races.filter(r => r.date < today);
  const goal = m.goalMin ? `Meta ${fmtTime(m.goalMin)}` : `Previsão hoje ${fmtTime(m.predicted)}`;

  return (
    <Screen>
      <PageHeader title="Provas" subtitle={hasTarget
        ? 'A prova alvo define o ciclo. Provas B e C entram no meio, e o plano se ajusta ao redor delas.'
        : 'Sem prova-alvo por enquanto. Quando tiver uma, cadastre aqui: o plano monta o ciclo até ela.'} />

      {hasTarget ? <>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/race', params: { id: 'target' } })}>
          <Card highlight style={{ borderRadius: 24, padding: 18 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <PriorityBadge p="A" />
              <T muted size={12}>{raceDayLabel(p.raceDate, today)}</T>
            </Row>
            <Display size={24}>{p.raceName || (m.trail ? 'Prova de trail' : 'Prova alvo')}</Display>
            <T muted size={14}>{fmtShort(p.raceDate)} · {m.trail ? `${m.raceKm} km · ${m.dplus} m D+ · trail` : `${m.raceKm} km · rua`}</T>
            <Row style={{ justifyContent: 'space-between' }}>
              <T size={13} color={c.accent}>{goal}</T>
              <T muted size={13}>Editar ›</T>
            </Row>
          </Card>
        </Pressable>
        {cancelling ? (
          <Card>
            <T weight="semi">Cancelar a prova-alvo?</T>
            <T muted size={13}>Para trocar por outra prova, toque em "Editar" acima. Se não vai mais correr nenhuma:</T>
            <Btn label="Continuar treinando sem prova" onPress={async () => { setCancelling(false); await dropTarget(); }} />
            <T muted size={12}>Seus treinos feitos continuam no histórico. O plano segue em manutenção, sem data para acabar.</T>
            <Btn label="Encerrar o ciclo e montar outro plano" kind="secondary" onPress={reset} />
            <Btn label="Voltar" kind="ghost" onPress={() => setCancelling(false)} />
          </Card>
        ) : <TextLink onPress={() => setCancelling(true)}>Cancelar prova-alvo</TextLink>}
      </> : (
        <Card highlight style={{ borderRadius: 24, padding: 18 }}>
          <T muted size={12}>SEU OBJETIVO</T>
          <Display size={22}>{goalLabel(p)}</Display>
          <T muted size={13}>{p.goal === 'maintain' ? 'Plano contínuo: o volume fica estável e os treinos se renovam a cada bloco de 4 semanas.'
            : p.goal === 'start' ? `Desafio final: correr 5 km em ${fmtShort(p.raceDate)}.`
            : `Tomada de tempo em ${fmtShort(p.raceDate)}.`}</T>
          <Btn label="Definir uma prova-alvo" icon="flag" onPress={() => router.push({ pathname: '/race', params: { id: 'target' } })} />
        </Card>
      )}

      <Row style={{ justifyContent: 'space-between' }}>
        <Display size={17}>{hasTarget ? 'Próximas provas no ciclo' : 'Provas no caminho (B e C)'}</Display>
        <T muted size={13}>{upcoming.length}</T>
      </Row>
      {upcoming.length ? upcoming.map(r => <RaceRow key={r.id} r={r} today={today} />) : (
        <View style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, gap: 6 }}>
          <T weight="semi">{hasTarget ? 'Nenhuma prova antes da alvo' : 'Nenhuma prova no calendário'}</T>
          <T muted size={13}>Vai correr uma prova de preparação? Adicione aqui: como B (importante, com mini-polimento) ou C (de treino).</T>
        </View>
      )}
      <Btn label="Adicionar prova" icon="flag" onPress={() => router.push({ pathname: '/race', params: { id: 'new' } })} />

      {past.length ? <>
        <Display size={17}>Provas realizadas</Display>
        {past.map(r => {
          const s = all.find(x => x.raceId === r.id);
          return (
            <Card key={r.id} style={{ paddingVertical: 12 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}><T weight="semi">{r.name || 'Prova'}</T><T muted size={12}>{fmtShort(r.date)} · {r.km} km</T></View>
                <T size={13} color={s?.status === 'done' ? c.accent : c.muted}>{s?.status === 'done' ? (s.realMin ? `${fmtTime(Number(s.realMin))}` : 'Feita') : 'Sem registro'}</T>
              </Row>
            </Card>
          );
        })}
      </> : null}
    </Screen>
  );
}

function PriorityBadge({ p }: { p: 'A' | 'B' | 'C' }) {
  const bg = p === 'A' ? c.accent : p === 'B' ? c.mid : c.line;
  const label = p === 'A' ? 'PROVA ALVO' : p === 'B' ? 'PROVA B · IMPORTANTE' : 'PROVA C · TREINO';
  return <Text style={{ alignSelf: 'flex-start', fontFamily: f.semi, fontSize: 11, letterSpacing: 0.5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', backgroundColor: bg, color: p === 'C' ? c.ink : c.accentInk }}>{label}</Text>;
}

function RaceRow({ r, today }: { r: Race; today: string }) {
  const rec = recoveryDays(r);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/race', params: { id: r.id } })}>
      <Card style={{ paddingVertical: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <PriorityBadge p={r.priority} />
          <T muted size={12}>{raceDayLabel(r.date, today)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T weight="semi" size={16}>{r.name || 'Prova'}</T>
            <T muted size={13}>{fmtShort(r.date)} · {r.km} km{r.dplus ? ` · ${r.dplus} m D+` : ''} · {r.mode === 'trail' ? 'trail' : 'rua'}</T>
          </View>
          <T muted size={16}>›</T>
        </Row>
        <T muted size={12}>{r.priority === 'B' ? `Treinos mais leves nos 2 dias antes e ${rec} dias de recuperação depois.` : `Entra no lugar do treino do dia; ${rec} ${rec === 1 ? 'dia leve' : 'dias leves'} depois.`}</T>
      </Card>
    </Pressable>
  );
}
