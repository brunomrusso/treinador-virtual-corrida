import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  athleteModel, filterResults, fmtPace, fmtRaceTime, fmtShort, fmtTime, goalLabel, historyTotals, personalRecords, RACE_CATEGORIES, raceCalendar, raceCategory, raceDayLabel, raceMedals,
  type CalendarItem, type CalendarKind, type RaceCategory, type RaceResult, type ResultSort,
} from '@tvc/engine';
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
  const medals = raceMedals(results);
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
          {list.map(i => <CalendarRow key={i.key} i={i} today={today} medal={i.resultId ? medals.get(i.resultId) : undefined} />)}
        </View>
      ) : null) : (
        <View style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, gap: 6 }}>
          <T weight="semi">Nada em {year}</T>
          <T muted size={13}>{year < thisYear ? 'Registre as provas que você já correu: com o Strava, o app busca a corrida pela data.' : 'Adicione as provas que pretende correr. Antes da prova alvo, entram no plano como B (importante) ou C (de treino).'}</T>
        </View>
      )}
      {error ? <Notice tone="warn">{`Não foi possível carregar o histórico: ${error}`}</Notice> : null}

      <Row style={{ gap: 8 }}>
        <Btn label="Adicionar prova" onPress={() => router.push({ pathname: '/race', params: { id: 'new' } })} style={{ flex: 1 }} />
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

      {results.length ? <History results={results} medals={medals} /> : null}
    </View>
  );
}

const SORTS: [ResultSort, string][] = [['recent', 'Recentes'], ['best', 'Melhores'], ['longest', 'Mais longas'], ['oldest', 'Antigas']];
const MEDAL = { 1: '#F5C542', 2: '#C9D1DB', 3: '#D08A4E' } as const;

/** Medalha: 1º, 2º ou 3º melhor da categoria */
function Medal({ n }: { n: 1 | 2 | 3 }) {
  return (
    <View accessibilityLabel={`${n}º melhor na distância`} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: MEDAL[n], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: f.semi, fontSize: 11, color: '#1A1A1A' }}>{n}</Text>
    </View>
  );
}

/** Histórico de provas feitas: filtro por distância, ordenação e medalhas dos 3 melhores por categoria. */
function History({ results, medals }: { results: RaceResult[]; medals: Map<string, 1 | 2 | 3> }) {
  const [cat, setCat] = useState<RaceCategory | 'all'>('all');
  const [sort, setSort] = useState<ResultSort>('recent');
  const counts = new Map<RaceCategory, number>();
  for (const r of results) counts.set(raceCategory(r), (counts.get(raceCategory(r)) ?? 0) + 1);
  const cats = RACE_CATEGORIES.filter(x => counts.get(x.id));
  const list = filterResults(results, cat, sort);
  const t = historyTotals(list);
  const chip = (id: RaceCategory | 'all', label: string, n: number) => {
    const on = cat === id;
    return (
      <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setCat(id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : 'transparent' }}>
        <Text style={{ fontFamily: on ? f.semi : f.medium, fontSize: 13, color: on ? c.accent : c.ink }}>{label}</Text>
        <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>{n}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Display size={17}>Provas que você fez</Display>
        <T muted size={12}>{t.count} {t.count === 1 ? 'prova' : 'provas'} · {t.km.toLocaleString('pt-BR')} km{t.dplus ? ` · ${t.dplus.toLocaleString('pt-BR')} m D+` : ''}{t.ultras ? ` · ${t.ultras} ${t.ultras === 1 ? 'ultra' : 'ultras'}` : ''}{t.countries > 1 ? ` · ${t.countries} países` : ''}</T>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {chip('all', 'Todas', results.length)}
        {cats.map(x => chip(x.id, x.label, counts.get(x.id)!))}
      </ScrollView>
      <Row style={{ gap: 6 }}>
        {SORTS.map(([id, label]) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: sort === id }} onPress={() => setSort(id)} hitSlop={4}
            style={{ paddingHorizontal: 10, height: 30, borderRadius: 8, justifyContent: 'center', backgroundColor: sort === id ? c.line : 'transparent' }}>
            <Text style={{ fontFamily: sort === id ? f.semi : f.body, fontSize: 12, color: sort === id ? c.ink : c.muted }}>{label}</Text>
          </Pressable>
        ))}
      </Row>
      {sort === 'best' && (cat === 'all' || cat === 'trail' || cat === 'ultra' || cat === 'other') ? (
        <T muted size={11}>Na rua, vale o tempo. Em trail, ultra e outras distâncias, o ritmo por km-esforço (km + D+/100), que compara percursos diferentes.</T>
      ) : null}
      {list.map(r => {
        const pace = r.timeSec ? fmtPace(r.timeSec / 60 / r.km) : null;
        const where = place(r);
        return (
          <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: r.id } })}>
            <Card style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, alignItems: 'center' }}>
                {medals.get(r.id) ? <Medal n={medals.get(r.id)!} /> : <Text style={{ fontFamily: f.semi, fontSize: 11, color: c.muted }}>{RACE_CATEGORIES.find(x => x.id === raceCategory(r))!.label}</Text>}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T weight="semi" numberOfLines={1}>{r.name}</T>
                <T muted size={12} numberOfLines={1}>{fmtShort(r.date)} {r.date.slice(0, 4)} · {n1(r.km)} km{r.dplus ? ` · ${r.dplus.toLocaleString('pt-BR')} m D+` : ''}{where ? ` · ${where}` : ''}</T>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: f.display, fontSize: 16, color: c.ink }}>{r.timeSec ? fmtRaceTime(r.timeSec) : '—'}</Text>
                {pace ? <T muted size={11}>{pace}/km</T> : null}
              </View>
            </Card>
          </Pressable>
        );
      })}
    </View>
  );
}

function dotStyle(k: CalendarKind) {
  if (k === 'done') return { backgroundColor: c.easy };
  if (k === 'target') return { backgroundColor: c.accent };
  if (k === 'unrecorded') return { borderWidth: 1.5, borderColor: c.mid, borderStyle: 'dashed' as const };
  return { borderWidth: 1.5, borderColor: k === 'B' ? c.mid : c.muted };
}

function CalendarRow({ i, today, medal }: { i: CalendarItem; today: string; medal?: 1 | 2 | 3 }) {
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
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {medal ? <Medal n={medal} /> : null}
          <T size={13} weight={i.kind === 'done' ? 'semi' : 'regular'} color={i.kind === 'done' ? c.ink : i.kind === 'unrecorded' ? c.mid : c.muted}>{right}</T>
        </View>
      </Card>
    </Pressable>
  );
}

function KindLabel({ k }: { k: CalendarKind }) {
  const [label, color] = k === 'done' ? ['FEITA', c.easy] : k === 'target' ? ['PROVA ALVO', c.accent] : k === 'B' ? ['B · IMPORTANTE', c.mid]
    : k === 'C' ? ['C · DE TREINO', c.muted] : ['SEM RESULTADO', c.mid];
  return <Text style={{ fontFamily: f.semi, fontSize: 10, letterSpacing: 0.5, color }}>{label}</Text>;
}
