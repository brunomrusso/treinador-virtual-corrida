import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { athleteModel, fmtRaceTime, fmtShort, fmtTime, goalLabel, personalRecords, raceCalendar, raceDayLabel, type CalendarItem, type CalendarKind } from '@tvc/engine';
import { useState } from 'react';
import { Btn, Card, Display, IconBtn, Notice, Row, Screen, T, PageHeader, TextLink } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { useRaceResults } from '../../src/lib/raceHistory';
import { usePlan } from '../../src/state/PlanContext';
import { c, f, n1 } from '../../src/theme';

/** Provas: a prova alvo (A), o calendário do ano (B/C e histórico) e os recordes pessoais. */
export default function Races() {
  const { plan, today, dropTarget, reset } = usePlan();
  const [cancelling, setCancelling] = useState(false);
  if (!plan) return null;
  const hasTarget = (plan.profile.goal ?? 'race') === 'race';
  const p = plan.profile;
  const m = athleteModel(p);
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
            <T muted size={14}>{fmtShort(p.raceDate)} · {m.trail ? `${m.raceKm} km · ${m.dplus} m D+ · trail` : `${m.raceKm} km · rua`}{place({ city: p.raceCity, country: p.raceCountry }) ? ` · ${place({ city: p.raceCity, country: p.raceCountry })}` : ''}</T>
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

      <RaceCalendar />
    </Screen>
  );
}

function PriorityBadge({ p }: { p: 'A' | 'B' | 'C' }) {
  const bg = p === 'A' ? c.accent : p === 'B' ? c.mid : c.line;
  const label = p === 'A' ? 'PROVA ALVO' : p === 'B' ? 'PROVA B · IMPORTANTE' : 'PROVA C · TREINO';
  return <Text style={{ alignSelf: 'flex-start', fontFamily: f.semi, fontSize: 11, letterSpacing: 0.5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', backgroundColor: bg, color: p === 'C' ? c.ink : c.accentInk }}>{label}</Text>;
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MON = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const place = (r: { city?: string | null; country?: string | null }) => [r.city, r.country && r.country !== 'Brasil' ? r.country : null].filter(Boolean).join(', ');

/** Calendário do ano: provas feitas (histórico), passadas sem registro e as próximas (alvo, B, C). */
function RaceCalendar() {
  const { plan, today } = usePlan();
  const { results, error } = useRaceResults();
  const items = raceCalendar(plan, results, today);
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([thisYear, ...items.map(i => Number(i.date.slice(0, 4)))])].sort();
  const nextUp = items.find(i => i.date >= today);
  const [year, setYear] = useState(() => (items.some(i => i.date.startsWith(String(thisYear))) || !nextUp ? thisYear : Number(nextUp.date.slice(0, 4))));
  const inYear = items.filter(i => i.date.startsWith(String(year)));
  const byMonth = MONTHS.map((_, m) => inYear.filter(i => Number(i.date.slice(5, 7)) === m + 1));
  const prs = personalRecords(results);
  const idx = years.indexOf(year);
  const done = inYear.filter(i => i.kind === 'done');

  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Display size={17}>Calendário</Display>
        <Row style={{ gap: 4 }}>
          <IconBtn icon="back" label="Ano anterior" onPress={() => setYear(idx > 0 ? years[idx - 1] : year - 1)} />
          <Text style={{ fontFamily: f.display, fontSize: 17, color: c.ink, minWidth: 48, textAlign: 'center' }}>{year}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Próximo ano" onPress={() => setYear(idx >= 0 && idx < years.length - 1 ? years[idx + 1] : year + 1)}
            style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, transform: [{ scaleX: -1 }] }}>
            <Icon name="back" size={18} color={c.ink} />
          </Pressable>
        </Row>
      </Row>

      {/* Ano em 12 colunas: um ponto por prova (verde = feita, contorno = futura) */}
      <Card style={{ paddingVertical: 12 }}>
        <View style={{ flexDirection: 'row' }}>
          {byMonth.map((list, m) => {
            const cur = year === thisYear && m === Number(today.slice(5, 7)) - 1;
            return (
              <View key={m} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 10, fontFamily: cur ? f.semi : f.body, color: cur ? c.accent : c.muted }}>{MON[m][0]}</Text>
                <View style={{ gap: 3, minHeight: 26, alignItems: 'center' }}>
                  {list.slice(0, 3).map(i => <View key={i.key} style={{ width: 8, height: 8, borderRadius: 4, ...dotStyle(i.kind) }} />)}
                </View>
              </View>
            );
          })}
        </View>
        <T muted size={12}>{done.length ? `${done.length} ${done.length === 1 ? 'prova feita' : 'provas feitas'} em ${year}` : `Nenhuma prova registrada em ${year}`}{inYear.length - done.length ? ` · ${inYear.length - done.length} no calendário` : ''}</T>
      </Card>

      {inYear.length ? byMonth.map((list, m) => list.length ? (
        <View key={m} style={{ gap: 8 }}>
          <T muted size={12} weight="semi">{MONTHS[m].toUpperCase()}</T>
          {list.map(i => <CalendarRow key={i.key} i={i} today={today} />)}
        </View>
      ) : null) : (
        <View style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, gap: 6 }}>
          <T weight="semi">Nada em {year}</T>
          <T muted size={13}>{year < thisYear ? 'Registre as provas que você já correu: com o Strava, o app busca a corrida pela data.' : 'Adicione as provas que pretende correr. Antes da prova alvo, entram no plano como B (importante) ou C (de treino).'}</T>
        </View>
      )}
      {error ? <Notice tone="warn">{`Não foi possível carregar o histórico: ${error}`}</Notice> : null}

      <Row style={{ gap: 8 }}>
        <Btn label="Adicionar prova" icon="flag" onPress={() => router.push({ pathname: '/race', params: { id: 'new' } })} style={{ flex: 1 }} />
        <Btn label="Já fiz uma" kind="secondary" onPress={() => router.push({ pathname: '/race-result', params: { id: 'new' } })} style={{ flex: 1 }} />
      </Row>

      {prs.road.length || prs.longestTrail ? (
        <Card>
          <Display size={17}>Recordes pessoais</Display>
          {prs.road.map(r => (
            <Pressable key={r.label} accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: r.resultId } })}>
              <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                <View style={{ flex: 1 }}><T size={14}>{r.label}</T><T muted size={12}>{r.name} · {fmtShort(r.date)}</T></View>
                <Text style={{ fontFamily: f.display, fontSize: 18, color: c.accent }}>{fmtRaceTime(r.timeSec)}</Text>
              </Row>
            </Pressable>
          ))}
          {prs.longestTrail ? (
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: prs.longestTrail!.id } })}>
              <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                <View style={{ flex: 1 }}><T size={14}>Trail mais longo</T><T muted size={12}>{prs.longestTrail.name} · {fmtShort(prs.longestTrail.date)}</T></View>
                <Text style={{ fontFamily: f.display, fontSize: 18, color: c.ink }}>{n1(prs.longestTrail.km)} km</Text>
              </Row>
            </Pressable>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}

function dotStyle(k: CalendarKind) {
  if (k === 'done') return { backgroundColor: c.easy };
  if (k === 'target') return { backgroundColor: c.accent };
  if (k === 'unrecorded') return { borderWidth: 1.5, borderColor: c.mid, borderStyle: 'dashed' as const };
  return { borderWidth: 1.5, borderColor: k === 'B' ? c.mid : c.muted };
}

function CalendarRow({ i, today }: { i: CalendarItem; today: string }) {
  const open = () => {
    if (i.kind === 'done') router.push({ pathname: '/race-result', params: { id: i.resultId! } });
    else if (i.kind === 'unrecorded') router.push({ pathname: '/race-result', params: { id: 'new', from: i.key } });
    else router.push({ pathname: '/race', params: { id: i.target ? 'target' : i.raceId! } });
  };
  const [, mm, dd] = i.date.split('-');
  const where = place(i);
  const right = i.kind === 'done' ? (i.timeSec ? fmtRaceTime(i.timeSec) : 'feita')
    : i.kind === 'unrecorded' ? 'registrar'
    : raceDayLabel(i.date, today);
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <Card highlight={i.kind === 'target'} style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, alignItems: 'center' }}>
          <Text style={{ fontFamily: f.display, fontSize: 20, color: c.ink }}>{Number(dd)}</Text>
          <Text style={{ fontFamily: f.semi, fontSize: 10, color: c.muted }}>{MON[Number(mm) - 1]}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <KindLabel k={i.kind} />
          <T weight="semi" numberOfLines={1}>{i.name}</T>
          <T muted size={12} numberOfLines={1}>{n1(i.km)} km{i.dplus ? ` · ${i.dplus.toLocaleString('pt-BR')} m D+` : ''} · {i.mode === 'trail' ? 'trail' : 'rua'}{where ? ` · ${where}` : ''}</T>
        </View>
        <T size={13} weight={i.kind === 'done' ? 'semi' : 'regular'} color={i.kind === 'done' ? c.ink : i.kind === 'unrecorded' ? c.mid : c.muted}>{right}</T>
      </Card>
    </Pressable>
  );
}

function KindLabel({ k }: { k: CalendarKind }) {
  const [label, color] = k === 'done' ? ['FEITA', c.easy] : k === 'target' ? ['PROVA ALVO', c.accent] : k === 'B' ? ['B · IMPORTANTE', c.mid]
    : k === 'C' ? ['C · DE TREINO', c.muted] : ['SEM RESULTADO', c.mid];
  return <Text style={{ fontFamily: f.semi, fontSize: 10, letterSpacing: 0.5, color }}>{label}</Text>;
}
